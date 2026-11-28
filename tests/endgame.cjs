const assert=require('node:assert/strict');
const Game=require('../game.js');
const evidence=require('./original-endgame-samples.json').cases;
const frame=1/30;
const names={TrollWeak:'greed',ToughTroll:'tough',Squid:'floater',Boss:'breeder',KillerBoss:'killer'};
function prepare(seed,removed){
  const g=new Game(seed);g.skipTutorial();
  const s=g.state;
  s.raidDay=s.day;s.raidSchedule=[];s.time=0;
  const gates=s.sites.filter(p=>p.kind==='portal' && !p.outerSpawner).sort((a,b)=>a.x-b.x);
  for(const p of gates.slice(0,removed)){p.level=0;p.hp=0;p.destroyedAt=s.elapsed;}
  s.destroyed=removed;
  return {g,s,gates};
}
function advance(g,until){
  for(let i=0;i<3000 && !until();i++)g.waveTick(frame);
  assert(until(),'portal dispatch did not finish');
}
function event(reference,name){return reference.events.find(v=>v.stage===name);}
function roster(batch,counts){
  for(const [raw,n] of Object.entries(counts))assert.equal(batch.group[names[raw]],n);
}

// Two different doors are hit before either one has been removed from the kingdom.
const win=evidence['end-win'],a=prepare('native-coincident-collapse',2);
a.g.destroyPortal(a.gates[2]);
const first=event(win,'first-hit');
assert.equal(a.s.waves[0].count,first.outstanding);
roster(a.s.waves[0].batches[0],first.queues[0].units);
assert.equal(a.s.destroyed,4-first.regular);
advance(a.g,()=>a.s.enemies.length===1);
a.g.destroyPortal(a.gates[3]);
assert.equal(a.s.finalBattle,false);
assert.equal(a.s.waves.reduce((n,w)=>n+w.count,0),event(win,'second-hit-before-first-crumble').outstanding);
// Restarting during both collapses restores the emitted enemy. The native
// game saves neither dead spawner, so loading cannot replay their removals.
const resumed=Game.load(a.g.save());
advance(a.g,()=>a.s.finalBattle);
assert.equal(resumed.state.enemies.length,1);
assert.equal(resumed.state.waves.length,0);
assert.equal(resumed.state.destroyed,4);
assert.equal(resumed.state.finalBattle,false);
assert.equal(a.s.destroyed,4);
// Both registrations expire before the last collapse enemy finishes appearing.
assert(a.s.enemies.length<first.outstanding*2 && a.s.enemies.length>=first.outstanding*2-2);
const outside=a.s.waves.filter(w=>w.batches.some(b=>b.name==='final'));
assert.equal(outside.length,2);
for(const [index,w] of outside.entries())roster(w.batches[0],win.outerBatches[index]);
advance(a.g,()=>a.s.waves.length===0);
const last=a.s.enemies.find(e=>e.kind==='greed');
a.s.enemies=[last];
a.g.checkRaidOutcome(true);assert.equal(a.s.status,'playing');
a.g.sunriseRaid();a.g.checkRaidOutcome(true);
assert(last.flee && a.s.enemies.includes(last));
assert.equal(a.s.status,event(win,'completed').won?'won':'lost');

// An empty registry alone cannot win. A genuine transition from attacking to
// finished can win with future enemies still queued by the outer portals.
const fast=evidence['end-queue'],b=prepare('native-pending-final',3);
b.g.destroyPortal(b.gates[3]);b.g.waveTick(frame);
assert(b.s.finalBattle && b.s.waves.length===2);
b.g.checkRaidOutcome(false);assert.equal(b.s.status,'playing');
advance(b.g,()=>b.s.enemies.length>0);
assert(b.s.waves.some(w=>w.count>0));
const prior=b.g.raidIsAttacking();
for(const e of b.s.enemies)e.flee=true;
b.g.checkRaidOutcome(prior);
assert.equal(b.s.status,event(fast,'completed').won?'won':'lost');

// Use the ordinary enemy collision and airborne crown sequence during the final.
const loss=evidence['end-loss'],c=prepare('native-final-crown',3);
c.g.destroyPortal(c.gates[3]);c.g.waveTick(frame);
advance(c.g,()=>c.s.enemies.some(e=>e.kind==='greed'));
const raider=c.s.enemies.find(e=>e.kind==='greed'),p=c.s.player;
p.coins=0;p.x=c.g.center;p.grace=0;
raider.x=p.x;raider.cooldown=0;raider.stun=0;
c.g.enemyTick(frame);
assert(c.s.crown && !p.crowned && c.s.status==='playing');
p.x+=500;
for(let i=0;i<90 && !c.s.crown.landed;i++)c.g.coinTick(frame);
assert(c.s.crown.landed);
raider.x=c.s.crown.x;raider.cooldown=0;
c.g.enemyTick(frame);c.g.checkRaidOutcome(true);
assert.equal(c.s.status,event(loss,'completed').won?'won':'lost');
assert(c.s.waves.length>0);
require('./defeat-retreat.cjs');
if(require.main===module)console.log('通过原版三组终局测验：同步破门、撤退及待生波次、空袋失冠。');
