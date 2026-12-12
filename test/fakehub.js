// A tiny WebSocket server that speaks just enough of the hub protocol for the tests
// (S21): the upgrade handshake, text frames and close frames. No dependency.
const http = require('http');
const crypto = require('crypto');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function frame(text, opcode = 0x1) {
  const body = Buffer.from(text);
  const n = body.length;
  const head = n < 126 ? Buffer.from([0x80 | opcode, n])
    : n < 65536 ? Buffer.from([0x80 | opcode, 126, n >> 8, n & 255])
      : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | opcode; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })();
  return Buffer.concat([head, body]);
}

// Parse complete client frames out of buf. Returns { frames: [{ opcode, text }], rest }.
function parse(buf) {
  const frames = [];
  let off = 0;
  for (;;) {
    if (buf.length - off < 2) break;
    const opcode = buf[off] & 0x0f;
    let len = buf[off + 1] & 0x7f;
    let p = off + 2;
    if (len === 126) { if (buf.length - p < 2) break; len = buf.readUInt16BE(p); p += 2; }
    else if (len === 127) { if (buf.length - p < 8) break; len = Number(buf.readBigUInt64BE(p)); p += 8; }
    const masked = buf[off + 1] & 0x80;
    if (buf.length - p < (masked ? 4 : 0) + len) break;
    const mask = masked ? buf.subarray(p, p + 4) : null;
    if (masked) p += 4;
    const data = Buffer.from(buf.subarray(p, p + len));
    if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
    frames.push({ opcode, text: data.toString('utf8') });
    off = p + len;
  }
  return { frames, rest: buf.subarray(off) };
}

// handler(conn, frame): called with each JSON frame a client sends.
// conn: { send(obj), close(code, reason), hello } (hello: the client's hello frame).
// Resolves { url, port, conns, close() } once listening on a free port.
function startFakeHub(handler) {
  const conns = new Set();
  const server = http.createServer((_req, res) => { res.statusCode = 404; res.end(); });
  server.on('upgrade', (req, socket) => {
    const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + GUID).digest('base64');
    socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade', `Sec-WebSocket-Accept: ${accept}`, '', ''].join('\r\n'));
    let buf = Buffer.alloc(0);
    const conn = {
      hello: null,
      path: req.url,
      send: (obj) => { if (!socket.destroyed) socket.write(frame(JSON.stringify(obj))); },
      close: (code = 1000, reason = '') => {
        if (socket.destroyed) return;
        const b = Buffer.alloc(2 + Buffer.byteLength(reason));
        b.writeUInt16BE(code, 0);
        b.write(reason, 2);
        socket.write(frame(b, 0x8));
        socket.end();
      },
      drop: () => socket.destroy(),
    };
    conns.add(conn);
    socket.on('close', () => conns.delete(conn));
    socket.on('error', () => {});
    socket.on('data', (chunk) => {
      const { frames, rest } = parse(Buffer.concat([buf, chunk]));
      buf = rest;
      for (const f of frames) {
        if (f.opcode === 0x8) { conn.close(1000); continue; }
        if (f.opcode !== 0x1) continue;
        let obj;
        try { obj = JSON.parse(f.text); } catch { continue; }
        if (obj.t === 'hello') conn.hello = obj;
        handler(conn, obj);
      }
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    resolve({
      url: `http://127.0.0.1:${port}`, port, conns,
      close: () => new Promise((r) => { for (const c of conns) c.drop(); server.close(() => r()); }),
    });
  }));
}

module.exports = { startFakeHub };
