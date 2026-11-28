const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const Real=require('../game.js');
// SHA-256 of the six integer counts for each input 0..201, derived from the game curves.
const expected={
  "blood": "181f8335a08e970e046a7ef351ee5be576c3004cceed79d6fd2c46d3dbf20c3d",
  "final": "0bcacd85f0f6dd5c3678b5f8cf02725d8af7dab52ef556be6ea1a892a24be007",
  "killer": "2f727e3ea139e2a56684be4952467aeb2271959cda08e9a0a10118fccdca24ec",
  "collapse": "0fec625da2edc9196404573175dd1cc6eebfddb42fb39a955ae4406ec276bdca",
  "defense": "0d49dca3a892a57f963465e3a51d964b75300dfacfa87167e9efb147e99416ab",
  "recovery": "1e6368632cdbf22ab4ca81168e50eba07dab3c11ee574981fe9def99d1f897d6",
  "regular": "f2580e55145852dbb1cdd8d24dedb0ed25db47aa8a81d8cc964139e1749c2875"
};
const sample=runningGame('wave-evidence');
for(const [mode,digest] of Object.entries(expected)){
  const rows=Array.from({length:202},(_,index)=>Object.values(sample.classicRaidCounts(mode,index)));
  const hash=createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  assert.equal(hash,digest,mode+' changed');
}
function runningGame(seed){const g=new Real(seed);g.skipTutorial();return g;}
function wait(g,seconds) {for(let i=0;i<seconds*30;i++)g.waveTick(1/30);}
const raid=runningGame('wave-e2e');
raid.waveTick(1/30);
assert.equal(raid.state.raidSchedule.length,2);
const start=raid.state.time, schedule=structuredClone(raid.state.raidSchedule);
for(const e of schedule) assert(e.warning<e.departure && e.departure>0);
raid.state.time=0.99;
wait(raid,1);
assert.equal(raid.state.enemies.length,2);
const g2=runningGame('wave-2');
g2.state.raidDay=1;g2.state.raidSchedule=[];
g2.state.sites.filter(b=>b.kind==='portal'&&b.side===-1).forEach(b=>b.level=0);
g2.queueClassicWave('regular',10,-1);
g2.queueClassicWave('regular',10,1);
assert.equal(g2.state.waves.length,1);assert.equal(g2.state.waves[0].side,1);assert.equal(g2.state.waves[0].count,26);
const m=runningGame('wave-3');m.state.raidDay=1;m.state.raidSchedule=[];let gates=m.state.sites.filter(b=>b.kind==='portal');
m.destroyPortal(gates[0]);assert.equal(m.state.waves[0].count,32);assert.equal(gates[0].collapsePending,true);
const save=m.save();const n=Real.load(save);
for(let i=0;i<500;i++){m.waveTick(1/30);n.waveTick(1/30);}
assert.equal(gates[0].collapsePending,false);assert.equal(m.state.enemies.length,32);
assert.equal(n.state.sites.some(g=>g.id===gates[0].id),false);
assert.equal(n.state.enemies.length,0);assert.equal(n.state.destroyed,1);
assert.equal(n.state.finalBattle,false);
m.destroyPortal(gates[1]);m.destroyPortal(gates[2]);m.state.day=10;m.destroyPortal(gates[3]);
assert.equal(m.state.finalBattle,false);
assert.equal(m.state.waves.filter(w=>w.batches.some(b=>b.name==='collapse')).length,3);
for(let i=0;i<900 && !m.state.finalBattle;i++)m.waveTick(1/30);
assert.equal(m.state.finalBattle,true);
assert.equal(m.state.waves.filter(w=>w.batches.some(b=>b.name==='final')).length,2);
const h=runningGame('defense');h.state.raidDay=1;h.state.raidSchedule=[];
const pg=h.state.sites.find(b=>b.kind==='portal');pg.hp--;h.state.player.x=pg.x;
wait(h,12);assert(h.state.enemies.length>=1);assert(h.state.enemies.length<=2);
// Only a nonempty SpawnEnemies call can overwrite closeAfterSpawn. A
// subsequent guard batch keeps the gate open, but an empty recovery roster
// leaves the existing regular wave's pending close intact.
for(const [second,expectOpen] of [['defense',true],['recovery',false]]){
  const one=runningGame('last-spawn-'+second);
  one.state.raidDay=1;one.state.raidSchedule=[];
  const portal=one.state.sites.filter(b=>b.kind==='portal'&&b.side===1).sort((a,b)=>a.x-b.x)[0];
  one.queueClassicWave('regular',0,1);one.queueClassicWave(second,0,1);
  wait(one,3);assert.equal(portal.open,expectOpen);assert.equal(one.state.waves.length,0);
}
const legacy=runningGame('legacy-and-current');
legacy.state.raidDay=1;legacy.state.raidSchedule=[];
legacy.state.waves.push({side:-1,x:300,count:1,total:1,timer:0,retaliation:true,roster:['masked']});
legacy.queueClassicWave('regular',0,1);
const resumed=Real.load(legacy.save());
wait(resumed,2);
assert.equal(resumed.state.waves.length,0);
assert.deepEqual(resumed.state.enemies.map(e=>e.kind).sort(),['greed','masked']);
require('./endgame.cjs');
require('./natural-campaign.cjs');
console.log('PASS wave sources, clocks, double serving at same gate, portal defense, collapse, final wave, mid-queue replay and older save migration.');
