'use strict';
const assert=require('node:assert/strict');
const Game=require('../game.js');
const samples=require('./original-final-crown-order.json');
const frame=1/30;

for(const [mode,ref] of Object.entries(samples.cases)){
  const g=new Game('end-crown-'+mode);
  g.skipTutorial();
  const s=g.state, gates=s.sites.filter(b=>b.kind==='portal' && !b.outerSpawner);
  for(const gate of gates.slice(0,3)){gate.level=0;gate.hp=0;gate.destroyedAt=s.elapsed;}
  s.destroyed=3;
  g.destroyPortal(gates[3]);
  for(let i=0;i<3000 && !s.enemies.some(e=>e.kind==='greed');i++)g.waveTick(frame);
  const raider=s.enemies.find(e=>e.kind==='greed');
  assert(raider && s.finalBattle);
  s.player.coins=0;s.player.x=g.center;s.player.grace=0;
  raider.x=s.player.x;raider.cooldown=0;raider.stun=0;
  g.enemyTick(frame);
  assert(s.crown && !s.player.crowned);
  s.player.x+=9*40;
  if(mode==='resting'){
    for(let i=0;i<200 && !s.crown.landed;i++)g.coinTick(frame);
    assert(s.crown.landed && ref.physics.kinematic==='True');
  }else{assert(!s.crown.landed && s.crown.vy>0 && Number(ref.physics.vy)>0);}
  const attacking=g.raidIsAttacking();
  assert(attacking && s.status==='playing' && ref.before.won==='False');
  for(const enemy of s.enemies)enemy.flee=true;
  g.checkRaidOutcome(attacking);
  assert.equal(s.status,'won');
  assert(!s.player.crowned && s.crown && s.waves.some(w=>w.count>0));
  assert.equal(ref.after.won,'True');
  assert.equal(ref.after.crowned,'False');
  assert.equal(ref.after.worldCrown,'True');
}
console.log('最终反扑中，王冠飞行和悬停两个时点的原版胜负顺序均已复验。');
