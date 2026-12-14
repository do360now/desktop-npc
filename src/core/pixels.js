// Crisp pixel art (S16b): at full size every art pixel is a whole number of device pixels, at every
// Windows scale, and the sprite sits on the device-pixel grid (S20b: smooth between depths).
// Loads with a <script> tag and with require().
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcPixels = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // Device pixels per art pixel at full size: Ai-01 is about 1/8 of the monitor
  // height, in whole device pixels per art pixel (at least 1). With the 128x160 art
  // that is 148 device px up to 1440p/1600p and 296 px from 1800p (cmc, look #7720:
  // sharp whole steps, no in-between size).
  function basePx(screenHeightDevice, charH) {
    return Math.max(1, Math.round(screenHeightDevice / 8 / charH));
  }

  // The drawn scale nearest to `scale` whose art pixel is a whole number of device
  // pixels (at least 1).
  function snapScale(scale, base) {
    return Math.max(1, Math.round(scale * base)) / base;
  }

  // S20b: whole device pixels per art pixel to blow the art up by before the browser
  // shows it at `scale` (never smaller than shown, so it is only ever shrunk a little).
  // Exactly `base` at full size.
  function drawPx(scale, base) {
    return Math.max(1, Math.ceil(scale * base - 1e-6));
  }

  // v (CSS pixels) rounded to the device-pixel grid.
  function snap(v, dpr) {
    return Math.round(v * dpr) / dpr;
  }

  return { basePx, snapScale, drawPx, snap };
});
