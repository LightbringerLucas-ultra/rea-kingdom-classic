(() => {
  'use strict';
  // ScreenManager measures the field in world units, with 32 pixels per unit.
  function zoomFor(width, height, preference) {
    const lower = Math.max(1, Math.ceil(Math.max(height / 9, width / 16) / 32));
    const upper = Math.floor(Math.min(height / 6, width / 9) / 32);
    return { lower, upper: Math.max(lower, upper), value: Math.max(lower, Math.min(upper, preference)) };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { zoomFor };
  if (typeof document === 'undefined') return;

  const key = 'classic-study-zoom';
  let preference = 100;
  let lastWidth, lastHeight, current;
  try {
    const saved = Number(localStorage.getItem(key));
    if (Number.isSafeInteger(saved) && saved > 0) preference = saved;
  } catch {}

  function update(width, height) {
    if (width === lastWidth && height === lastHeight) return current.value;
    lastWidth = width;
    lastHeight = height;
    current = zoomFor(width, height, preference);
    preference = current.value;
    try { localStorage.setItem(key, String(preference)); } catch {}
    return preference;
  }
  globalThis.classicViewportZoom = update;
})();
