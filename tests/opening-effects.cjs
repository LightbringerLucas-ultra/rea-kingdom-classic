const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const sample=require('./original-title-impact.json');
require('../assets/opening-title-data.js');
const pieces=globalThis.ClassicOpeningTitle.layers;
const expected=sample.inscription;
assert.equal(pieces.length,expected.stones);
assert.equal(pieces.filter(p=>p.dust).length,expected.dustEmitters);
assert.equal(pieces.filter(p=>p.shake).length,expected.shakeOnGround);
for(const contact of [sample.firstContact,sample.firstShakingContact]){
  const piece=pieces.find(p=>p.name===contact.stone);
  assert(piece?.dust && piece.shake===contact.shakeOnGround);
}
const png=fs.readFileSync(path.join(__dirname,'../assets/opening-dust.png'));
assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],expected.dustTexturePixels);
console.log('通过开场石片的扬尘、落地震动标志与四帧原图规格。');
