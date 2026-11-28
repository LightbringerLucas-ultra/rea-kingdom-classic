(() => {
  'use strict';
  const glyphImage = new Image();
  glyphImage.src = new URL('assets/pause/roman.png', document.currentScript.src).href;
  let latest = '', shade = '#412d2b', ink = null;
  function tintEndingDay(color) {
    if (!ink || shade === color) return;
    shade = color;
    ink.globalCompositeOperation = 'source-in';
    ink.fillStyle = color;
    ink.fillRect(0, 0, ink.canvas.width, ink.canvas.height);
    ink.globalCompositeOperation = 'source-over';
  }
  function showEndingDay(text) {
    latest = text;
    const panel = document.getElementById('endingDays');
    panel.textContent = text;
    if (!glyphImage.naturalWidth) return;
    const glyphs = Array.from(text, c => ClassicPauseDayGlyphs[c]);
    const letters = glyphs.reduce((sum, glyph) => sum + glyph[5] * 1.5, 0);
    const bitmap = document.createElement('canvas');
    bitmap.width = Math.max(1, Math.ceil(letters));
    bitmap.height = 64;
    const ctx = bitmap.getContext('2d');
    ink = ctx;
    ctx.imageSmoothingEnabled = false;
    let x = 0;
    for (const [sx, w, h, left, top, advance] of glyphs) {
      ctx.drawImage(glyphImage, sx, 0, w, h, Math.round(x + left * 1.5),
        Math.round(47 - top * 1.5), Math.round(w * 1.5), Math.round(h * 1.5));
      x += advance * 1.5;
    }
    bitmap.textContent = text;
    bitmap.setAttribute('aria-hidden','true');
    panel.replaceChildren(bitmap);
    panel.style.setProperty('--ink-width', String(bitmap.width));
    panel.classList.add('nativeDay');
    const color = shade;
    shade = '';
    tintEndingDay(color);
  }
  glyphImage.onload = () => { if (latest) showEndingDay(latest); };
  globalThis.showClassicEndingDay = showEndingDay;
  globalThis.tintClassicEndingDay = tintEndingDay;
})();
