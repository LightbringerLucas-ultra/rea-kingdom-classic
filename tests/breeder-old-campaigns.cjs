const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto');
const Game=require('../game.js'),cases=require('./繁殖怪旧局/cases.json');
for(const sample of cases){
  const bytes=zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'繁殖怪旧局',sample.file)));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),sample.uncompressedSHA256);
  const game=Game.load(bytes.toString('utf8')),s=game.state;
  assert.equal(s.day,sample.originDay);assert.equal(s.destroyed,4);assert.equal(s.status,'playing');
  assert.equal(s.enemies.filter(e=>e.kind==='breeder'&&e.hp>0).length,9);
  let frames=0;
  while(s.status==='playing' && frames<=sample.forestGrassDefeatFrame){game.step(1/30,{});frames++;}
  assert.equal(frames,sample.forestGrassDefeatFrame);assert.equal(s.status,'lost');assert.equal(s.player.crowned,false);
  console.log(sample.file+'，持冠原地等待 '+(frames/30).toFixed(1)+' 秒后被夺冠。');
}
