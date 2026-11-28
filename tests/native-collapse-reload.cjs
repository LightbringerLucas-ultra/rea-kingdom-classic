const assert = require('node:assert/strict');
const Game = require('../game.js');
const observed = require('./original-collapse-reload.json');
const prior = require('./original-second-portal.json');

const {beforeRift, afterRift} = observed;
assert.equal(observed.build,1062187);
assert.equal(beforeRift.day,19);
assert.equal(beforeRift.hour,12.6323);
assert.equal(afterRift.day,19);
assert.equal(afterRift.hour,14.47239);
assert.equal(beforeRift.saveSha256.toUpperCase(),prior.afterFall.sha256.toUpperCase());
assert.equal(afterRift.saveSha256.toUpperCase(),prior.afterDeregistration.sha256.toUpperCase());
assert.deepEqual(beforeRift.enemies,['Troll P10@164.400']);
assert.equal(afterRift.enemies.length,41);
assert.deepEqual(beforeRift.rifts,[106]);
assert.deepEqual(afterRift.rifts,[106,166]);
assert.deepEqual(beforeRift.portals,afterRift.portals);
assert.equal(beforeRift.registered,2);
assert.equal(afterRift.registered,2);

const g = new Game('native-dying-portal-save');
g.skipTutorial();
const s=g.state, at=x=>g.center+(x+4)*40, worldX=p=>(p.x-g.center)/40-4;
s.day=20;s.raidDay=s.day;s.raidSchedule=[];s.time=0;
s.sites=[g.camp];s.enemies=[];s.people=[];s.waves=[];s.destroyed=1;
function addPortal(x,hp,outer=false) {
  const gate=g.site('portal',at(x),hp>0?1:0,Math.sign(x+4));
  gate.hp=hp;gate.maxHp=100;gate.outerSpawner=outer;
  return gate;
}
for(const [x,hp,outer] of beforeRift.portals)addPortal(x,hp,outer);
addPortal(106,0);
const east=addPortal(166,1);
function checkObjects(model,record) {
  const live=model.state.sites.filter(p=>p.kind==='portal' && p.level>0)
    .map(p=>[worldX(p),p.hp,!!p.outerSpawner]).sort((a,b)=>a[0]-b[0]);
  assert.deepEqual(live,record.portals);
  const rifts=model.state.sites.filter(p=>p.kind==='portal' && !p.level && !p.collapsePending)
    .map(worldX).sort((a,b)=>a-b);
  assert.deepEqual(rifts,record.rifts);
  assert.equal(model.state.destroyed,4-record.registered);
}
function tickUntil(model,test) {
  for(let i=0;i<3000 && !test();i++)model.waveTick(1/30);
  assert(test());
}
g.queueClassicWave('defense',19,1);
tickUntil(g,()=>s.enemies.length===beforeRift.enemies.length);
g.destroyPortal(east);
assert.equal(s.waves.find(w=>w.gate===east.id).count,50);
const liveEnemies=structuredClone(s.enemies);
const resaved=Game.load(g.save());
const oldFormat=Game.load(JSON.stringify(s));
for(const reloaded of [resaved,oldFormat]){
  checkObjects(reloaded,beforeRift);
  assert.deepEqual(reloaded.state.enemies,liveEnemies);
  assert.equal(reloaded.state.waves.length,0);
  for(let i=0;i<1200;i++)reloaded.waveTick(1/30);
  assert.deepEqual(reloaded.state.enemies,liveEnemies);
  checkObjects(reloaded,beforeRift);
}
// Saving never changes the live collapse. An unrelated intact source keeps
// its own queue on restart, even if both sources had pending emissions.
assert(east.collapsePending);
g.queueClassicWave('regular',0,-1);
const unrelated=s.waves.find(w=>w.side===-1);
const overlapping=Game.load(g.save());
assert.deepEqual(overlapping.state.waves,[unrelated]);
tickUntil(overlapping,()=>!overlapping.state.waves.length);
assert.equal(overlapping.state.enemies.length,liveEnemies.length+unrelated.count);
tickUntil(g,()=>!east.collapsePending);
// The permanent rift now exists. Its former spawner cannot emit the last
// blueprint after a restart, even in the final emergence frame.
const completed=Game.load(g.save());
checkObjects(completed,afterRift);
assert.deepEqual(completed.state.enemies,s.enemies);
assert(!completed.state.waves.some(w=>w.gate===east.id));
console.log('通过两份原版新进程存档对照，核对零血门、裂隙、已出现敌人及独立队列。');
