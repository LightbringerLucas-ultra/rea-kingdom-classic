'use strict';
const assert=require('node:assert/strict');
const {MapRandom}=require('../layout.js');
const {source}=require('./original-menu-launch-random.json');
const first=source.mature,later=source.delayed;
assert.equal(first.slotSHA256,later.slotSHA256);
assert.notEqual(first.traceSHA256,later.traceSHA256);
assert.equal(later.seedNearLaunchUtc-first.seedNearLaunchUtc,166);
assert.equal(first.grass.length,78);
assert.equal(later.grass.length,first.grass.length);
const sequence=record=>{
  const rng=new MapRandom(record.seedNearLaunchUtc),result=[];
  const last=Math.max(...record.grass.flatMap(p=>[p.awake.draw,p.firstWait?.draw??0]));
  while(result.length<=last){result.push([rng.words[0],rng.words[3]]);rng.next();}
  return result;
};
const earlyDraws=sequence(first),laterDraws=sequence(later);
let changed=0,differentWait=0;
for(const [i,early] of first.grass.entries()){
  const next=later.grass[i];
  assert.equal(next.x,early.x);assert.equal(next.stage,early.stage);
  for(const field of ['awake','firstWait']){
    assert.equal(Boolean(early[field]),Boolean(next[field]));
    if(!early[field])continue;
    const predicted=later.loadDraw+(early[field].draw-first.loadDraw);
    assert.equal(predicted,next[field].draw);
    for(const [row,draw] of [[early,earlyDraws[early[field].draw]],[next,laterDraws[predicted]]]){
      assert.equal(draw[0],row[field].state);
      if(field==='awake')assert.equal(row.variant,draw[1]%8);
      else{
        assert.equal(row.firstWait.roll,Math.fround((draw[1]&0x7fffff)/0x7fffff));
        assert.equal(row.firstWait.interval,15);
      }
    }
  }
  if(early.variant!==next.variant)changed++;
  if(early.firstWait&&early.firstWait.roll!==next.firstWait.roll)differentWait++;
}
assert.equal(changed,70);assert.equal(differentWait,76);
const third=require('./original-menu-third-launch.json');
assert.equal(third.slotSHA256,first.slotSHA256);
assert.equal(third.results.length,first.grass.length);
const rng=new MapRandom(third.seed),world=[];
const lastDraw=third.loadDraw+Math.max(...first.grass.map(p=>p.firstWait?.draw||p.awake.draw))-first.loadDraw;
for(let draw=0;draw<=lastDraw;draw++){
  if(draw===third.loadDraw)assert.equal(rng.words[0],third.loadWord>>>0);
  world.push(rng.words[3]);rng.next();
}
let count=0;
for(const [i,p] of first.grass.entries()){
  const observed=third.results[i],at=draw=>world[third.loadDraw+draw-first.loadDraw];
  assert.equal(observed.x,p.x);
  assert.equal(at(p.awake.draw)%8,observed.variant);
  if(p.firstWait){
    assert.equal(Math.fround((at(p.firstWait.draw)&0x7fffff)/0x7fffff),observed.firstRoll);
    count++;
  }
}
assert.equal(count,third.firstWaits);
console.log('原版同一存档跨启动的 78 个外观和 76 次首轮计时，按第一次的抽取次序独立复算通过。');
