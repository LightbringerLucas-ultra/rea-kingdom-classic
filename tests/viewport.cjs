const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { zoomFor } = require('../viewport.js');
const lines = fs.readFileSync(path.join(__dirname, 'original-viewport.txt'), 'utf8').trim().split(/\r?\n/);
let zoom = 100;
for (const line of lines.filter(line => /^(resize|OnButton)/.test(line))) {
  const [action, ...fields] = line.split('|');
  const [width, height, min, max, expected] = fields.map(Number);
  const step = action === 'OnButtonZoomDown' ? -1 : action === 'OnButtonZoomUp' ? 1 : 0;
  const result = zoomFor(width, height, zoom + step);
  assert.deepEqual(result, { lower: min, upper: max, value: expected }, line);
  zoom = result.value;
}
assert.equal(zoomFor(1920,1080,100).value,5);
console.log('通过原版三种分辨率下连续调整窗口、设置按钮和倍率边界的16次读数。');
