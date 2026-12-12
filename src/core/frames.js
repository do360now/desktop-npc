// Frames: does a camera picture go with this event? Pure logic: the overlay draws the
// camera into a canvas and hands its pixels here. Loads with require() and with a
// <script> tag.
//
// thumb(imageData) shrinks a frame to a 16x16 grayscale array; changed(a, b) says
// whether two thumbnails differ by more than webcam noise and lighting flicker.
// create() keeps the last frame actually sent and decides, per event, whether to send:
// user turns always; ticks and [back] only when the scene changed or the last frame
// sent is older than RESEND_AFTER.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcFrames = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SIZE = 16; // thumbnails are SIZE x SIZE
  const THRESHOLD = 12; // mean absolute difference (0-255) that counts as a change
  const RESEND_AFTER = 5 * 60 * 1000; // ms: a tick sends a frame at least this often

  // imageData: { data: RGBA bytes, width, height } (a canvas ImageData).
  // Returns SIZE*SIZE grayscale values 0-255, each the average of its block of pixels.
  function thumb({ data, width, height }) {
    const sum = new Float64Array(SIZE * SIZE);
    const count = new Uint32Array(SIZE * SIZE);
    for (let y = 0; y < height; y++) {
      const by = Math.min(SIZE - 1, Math.floor((y * SIZE) / height));
      for (let x = 0; x < width; x++) {
        const bx = Math.min(SIZE - 1, Math.floor((x * SIZE) / width));
        const i = (y * width + x) * 4;
        sum[by * SIZE + bx] += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        count[by * SIZE + bx]++;
      }
    }
    return Array.from(sum, (s, i) => (count[i] ? Math.round(s / count[i]) : 0));
  }

  // Mean absolute difference between two thumbnails (0-255); Infinity if either is missing.
  function difference(a, b) {
    if (!a || !b || a.length !== b.length) return Infinity;
    let total = 0;
    for (let i = 0; i < a.length; i++) total += Math.abs(a[i] - b[i]);
    return total / a.length;
  }

  const changed = (a, b, threshold = THRESHOLD) => difference(a, b) > threshold;

  // now: a function returning milliseconds, injectable for tests.
  function create({ now = Date.now, threshold = THRESHOLD, resendAfter = RESEND_AFTER } = {}) {
    let last = null; // thumbnail of the last frame sent
    let lastAt = -Infinity;

    // kind: the event's kind; current: this moment's thumbnail.
    // Returns { send, why, diff }: why is user | first | changed | stale | same.
    function decide(kind, current) {
      const diff = difference(last, current);
      if (kind === 'typed' || kind === 'heard') return { send: true, why: 'user', diff };
      if (!last) return { send: true, why: 'first', diff };
      if (diff > threshold) return { send: true, why: 'changed', diff };
      if (now() - lastAt >= resendAfter) return { send: true, why: 'stale', diff };
      return { send: false, why: 'same', diff };
    }

    // The frame with this thumbnail went to the brain.
    function sent(current) {
      last = current;
      lastAt = now();
    }

    // The camera closed: the next frame starts afresh.
    function reset() {
      last = null;
      lastAt = -Infinity;
    }

    return { decide, sent, reset };
  }

  return { thumb, difference, changed, create, SIZE, THRESHOLD, RESEND_AFTER };
});
