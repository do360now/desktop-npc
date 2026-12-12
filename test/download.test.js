// Voice downloads (S13): checksum, resume with Range, retry, damaged files rejected.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const D = require('../src/voice/download.js');

const body = crypto.randomBytes(200000);
const sha = crypto.createHash('sha256').update(body).digest('hex');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ai01-dl-'));

function serve(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler).listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/f` }));
  });
}

// Serves body, honours Range; fails the first `fail` requests halfway through.
function rangeHandler(state) {
  return (req, res) => {
    state.requests.push(req.headers.range || '');
    const m = /bytes=(\d+)-/.exec(req.headers.range || '');
    const from = m ? +m[1] : 0;
    const part = body.subarray(from);
    res.writeHead(m ? 206 : 200, { 'content-length': part.length });
    if (state.fail > 0) {
      state.fail--;
      res.write(part.subarray(0, 50000));
      setTimeout(() => res.destroy(), 20);
      return;
    }
    res.end(part);
  };
}

test('verify() checks the SHA-256', async () => {
  const f = path.join(tmp(), 'x');
  fs.writeFileSync(f, body);
  assert.equal(await D.verify(f, sha), true);
  assert.equal(await D.verify(f, '0'.repeat(64)), false);
  assert.equal(await D.verify(path.join(tmp(), 'missing'), sha), false);
});

test('download() saves a good file and reports progress', async () => {
  const state = { requests: [], fail: 0 };
  const { server, url } = await serve(rangeHandler(state));
  const dest = path.join(tmp(), 'model.onnx');
  let last = 0;
  await D.download(url, dest, sha, { onProgress: (n) => { last = n; } });
  server.close();
  assert.equal(await D.verify(dest, sha), true);
  assert.equal(last, body.length);
  assert.equal(fs.existsSync(`${dest}.part`), false);
});

test('a dropped connection resumes where it stopped (Range)', async () => {
  const state = { requests: [], fail: 1 };
  const { server, url } = await serve(rangeHandler(state));
  const dest = path.join(tmp(), 'model.onnx');
  await D.download(url, dest, sha, { retryDelayMs: 0 });
  server.close();
  assert.equal(await D.verify(dest, sha), true);
  assert.equal(state.requests.length, 2);
  assert.match(state.requests[1], /^bytes=\d+-$/);
  assert.ok(+/\d+/.exec(state.requests[1])[0] > 0);
});

test('a damaged download is rejected and deleted', async () => {
  const { server, url } = await serve((req, res) => res.end(Buffer.from('not the model')));
  const dest = path.join(tmp(), 'model.onnx');
  await assert.rejects(D.download(url, dest, sha, { tries: 2, retryDelayMs: 0 }), /checksum/);
  server.close();
  assert.equal(fs.existsSync(dest), false);
  assert.equal(fs.existsSync(`${dest}.part`), false);
});

test('a file already there and correct is not fetched again', async () => {
  const dir = tmp();
  const dest = path.join(dir, 'model.onnx');
  fs.writeFileSync(dest, body);
  let asked = false;
  await D.download('http://127.0.0.1:1/never', dest, sha, { fetchImpl: async () => { asked = true; throw new Error('no'); } });
  assert.equal(asked, false);
});
