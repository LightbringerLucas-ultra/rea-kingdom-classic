const assert=require('node:assert/strict');
const Game=require('../game.js');
const ref=require('./original-live-portal-queue.json');
const native=ref.livePortal;
const types={TrollWeak:'greed',ToughTroll:'tough'};
const roster=sample=>Object.fromEntries(sample.split(',').map(row=>{
  const [name,count]=row.split(':');return [types[name],Number(count)];
}));

assert.equal(ref.build,1062187);
assert.equal(ref.saveSha256,'5d2a8203fcc7355dfa860da9777ade785578c5b37726f1194d8eacb35fb525c9');
assert.deepEqual(ref.savedFieldNames,['outerSpawner','spawnQueue','opened']);
assert(ref.savedAt.line>ref.startingWave.line && ref.savedAt.hour>ref.startingWave.hour);
assert.equal(native.hp,26);assert.equal(native.x,166);assert(native.opened && !native.outer);
const expected={greed:native.queue[0],tough:native.queue[2]};
assert.deepEqual(expected,{greed:15,tough:4});
assert.deepEqual(expected,roster(ref.freshLoad.roster));
assert.equal(ref.freshLoad.x,native.x);

const game=new Game('live-portal-save-0');game.skipTutorial();
const s=game.state;s.sites=[game.camp];s.enemies=[];s.people=[];s.waves=[];
s.day=ref.savedAt.day+1;s.raidDay=s.day;s.raidSchedule=[];s.bossDay=25;
const x=game.center+(native.x+4)*40;
const gate=game.site('portal',x,1,1);gate.hp=native.hp;gate.maxHp=100;
game.queueClassicWave('regular',ref.startingWave.day,1);
function activeCounts(wave){
  return Object.fromEntries(Object.entries(wave.batches[0].group).filter(([,count])=>count));
}
function advanceUntil(model,test){
  for(let i=0;i<1200 && !test();i++)model.waveTick(1/30);
  assert(test());
}
assert.deepEqual(activeCounts(s.waves[0]),roster(ref.startingWave.roster));
advanceUntil(game,()=>s.enemies.length===6);
assert.deepEqual(activeCounts(s.waves[0]),expected);
const existing=structuredClone(s.enemies);
const restored=Game.load(game.save());
const savedGate=restored.state.sites.find(p=>p.id===gate.id);
assert.equal(savedGate.hp,26);assert.equal(savedGate.open,true);assert(!savedGate.outerSpawner);
assert.deepEqual(restored.state.enemies,existing);
const pending=restored.state.waves[0];
assert.equal(pending.gate,savedGate.id);assert.equal(pending.count,19);
assert.deepEqual(activeCounts(pending),expected);
advanceUntil(restored,()=>!restored.state.waves.length);
const knownIds=new Set(existing.map(e=>e.id));
const afterResume=restored.state.enemies.filter(e=>!knownIds.has(e.id));
assert.equal(afterResume.length,19);assert.equal(new Set(afterResume.map(e=>e.id)).size,19);
const emitted={};
for(const enemy of afterResume){
  assert.equal(enemy.home,x);assert.equal(enemy.side,1);
  emitted[enemy.kind]=(emitted[enemy.kind]||0)+1;
}
assert.deepEqual(emitted,expected);
assert.deepEqual(restored.state.enemies.filter(e=>knownIds.has(e.id)),existing);
assert.equal(savedGate.hp,26);
console.log('通过26血活门的存读、原机19名待出敌人，以及学习版重载后逐一出现的15只普通怪和4只重甲怪。');
