const assert=require('node:assert/strict');
const Game=require('../game.js');
const original=require('./original-expedition-campaign.json');
const names={TrollWeak:'greed',ToughTroll:'tough',Squid:'floater'};
const airborne=original.events.find(event=>event.event==='FlyingEnabled');
assert(airborne,'the native game must have enabled a real flying actor');
const night=original.waves.find(row=>row.day===airborne.day && row.x===airborne.x && row.roster?.Squid);
assert(night && night.wave==='Boss' && night.side===-1 && night.scaled<airborne.scaled);
assert.deepEqual(night.roster,{Squid:1,ToughTroll:7,TrollWeak:23});

const game=new Game('expedition-natural-portal-release');
game.skipTutorial();
const state=game.state,frame=1/30;
// Share the observed west-side departure point relative to the starting camp.
// Other map blocks and random draws in this isolated fixture remain independent.
const campX=original.campWorldX;
const west=state.sites.filter(site=>site.kind==='portal' && !site.outerSpawner && site.side===night.side)
  .sort((a,b)=>Math.abs(a.x-game.center)-Math.abs(b.x-game.center));
west[0].x=game.center+(night.x-campX)*40;
west[1].x=west[0].x-500;
state.day=night.targetDay+1;state.time=0;state.raidDay=state.day;state.raidSchedule=[];
game.queueClassicWave('blood',night.targetDay,night.side);
assert.equal(state.waves.length,1);
const queued=state.waves[0];
assert.equal(queued.gate,west[0].id);
assert.equal(queued.x,west[0].x);
assert.equal(queued.batches.length,1);
const sequence=[];
for(let frameIndex=0;frameIndex<4000 && state.waves.length;frameIndex++){
  const before=state.enemies.length;
  game.waveTick(frame);
  const newCount=state.enemies.length-before;
  assert(newCount===0 || newCount===1,'each portal emission releases one individual');
  if(!newCount)continue;
  const actor=state.enemies.at(-1);
  assert.equal(actor.x,west[0].x);assert.equal(actor.side,night.side);
  sequence.push(actor.kind);
}
assert.equal(state.waves.length,0);
assert.equal(sequence.length,31);
for(const [name,count] of Object.entries(night.roster)){
  assert.equal(sequence.filter(v=>v===names[name]).length,count);
}
assert(original.events.some(row=>row.event==='MasonryReady' && row.day<night.day));
const masonry=original.events.filter(row=>row.event==='WallStarted' && row.level===3 && row.day<night.day);
assert.equal(new Set(masonry.map(row=>row.x)).size,2);
assert(masonry.every(row=>row.hp===200));
console.log('通过自然远征样本的西门血月，23普通、7披甲和1飞怪自同一队列逐只出门。');
require('./native-expedition-orders.cjs');
