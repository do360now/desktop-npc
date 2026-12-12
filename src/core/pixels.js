// Crisp pixel art (S16b): every art pixel is a whole number of device pixels, at every
// depth and every Windows scale, and the sprite sits on the device-pixel grid.
// Loads with a <script> tag and with require().
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcPixels = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // Device pixels per art pixel at full size: Ai-01 is about 1/8 of the monitor
  // height, and never less than 2 device pixels per art pixel.
  function basePx(screenHeightDevice, charH) {
    return Math.max(2, Math.round(screenHeightDevice / 8 / charH));
  }

  // The drawn scale nearest to `scale` whose art pixel is a whole number of device
  // pixels (at least 1).
  function snapScale(scale, base) {
    return Math.max(1, Math.round(scale * base)) / base;
  }

  // v (CSS pixels) rounded to the device-pixel grid.
  function snap(v, dpr) {
    return Math.round(v * dpr) / dpr;
  }

  return { basePx, snapScale, snap };
});
