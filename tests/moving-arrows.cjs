const assert=require('node:assert/strict');
const Game=require('../game.js');
const original=require('./original-moving-arrows.json');
const U=40,dt=original.fixedStep,launchY=20*U;
function setup(lane){
  const game=new Game('classic-arrow-motion'),s=game.state,x=game.center;
  game.skipTutorial();s.sites=[game.camp];s.people=[];s.animals=[];s.shots=[];
  game.random=()=>.5;
  const targets=[lane.front,lane.rear].map(([dx,dy])=>({
    id:game.id(),kind:'greed',x:x+dx*U,y:launchY+dy*U,dir:1,hp:10
  }));
  // Array order alone cannot select the nearer target when the ranks cross.
  s.enemies=[targets[1],targets[0]];game.launch(x,launchY,targets[0],'arrow',lane.blessed?2:1,-1,lane.blessed);
  const shot=s.shots[0];
  [shot.vx,shot.vy]=lane.velocity.map(v=>v*U);shot.gravityScale=lane.gravityScale;
  return {game,s,x,shot,targets};
}
const close=(a,b,message)=>assert.ok(Math.abs(a-b)<.0003,`${message} expected ${b}, got ${a}`);
for(const [name,lane] of Object.entries(original.cases)){
  const {game,s,x,shot,targets}=setup(lane);
  let hitStep,inactive;
  for(let n=1;n<=65;n++){
    for(const [i,actor] of targets.entries()){
      const v=i?lane.rear:lane.front;
      actor.x=x+(v[0]+v[2]*dt*n)*U;
      actor.y=launchY+(v[1]+v[3]*dt*n)*U;
    }
    game.shotTick(dt);
    if(!hitStep && targets.some(actor=>actor.hp!==10)){
      const ref=lane.firstHit;assert.ok(ref,`${name} unexpected damage`);hitStep=n;
      assert.deepEqual(targets.map(t=>t.hp),[ref.frontHp,ref.rearHp],name);
      assert.deepEqual(shot.hitIds,[targets[ref.actor==='front'?0:1].id],name);
      close((shot.x-x)/U,ref.arrowCenter[0],name+' hit x');
      close((shot.y-launchY)/U,ref.arrowCenter[1],name+' hit y');
      assert.ok(s.shots.includes(shot),name+' remains visible at impact');
      assert.deepEqual([shot.vx,shot.vy],[0,0],name+' stops at soft target');
    }
    if(!inactive && !s.shots.includes(shot))inactive=n;
    const ref=lane.samples.find(v=>v[0]===n);
    if(ref){
      const measured=[(shot.x-x)/U,(shot.y-launchY)/U,shot.vx/U,shot.vy/U];
      measured.forEach((v,i)=>close(v,ref[i+1],name+' flight sample at step '+n));
    }
  }
  assert.equal(hitStep??null,lane.firstHit?.step??null,name+' first damaging step');
  assert.equal(inactive??null,lane.firstInactiveStep,name+' inactive boundary');
  assert.deepEqual(targets.map(t=>t.hp),lane.finalHp,name+' final HP');
}

// The ordinary world runs at 30 Hz. Mixed calls still accumulate the native
// 50-Hz integrations; a saved fractional interval must survive Continue.
const lane=original.cases['free-flight'];
const regular=setup(lane),partitioned=setup(lane);
for(let i=0;i<20;i++)regular.game.shotTick(dt);
for(let i=0;i<5;i++)partitioned.game.shotTick(1/30);
const again=Game.load(partitioned.game.save());
for(let i=5;i<12;i++){partitioned.game.shotTick(1/30);again.shotTick(1/30);}
for(const other of [partitioned.shot,again.state.shots[0]]){
  for(const k of ['x','y','vx','vy','age','physicsRemainder'])close(other[k],regular.shot[k],k);
}
const stuck=setup(original.cases.toward);
for(let i=0;i<16 && !stuck.shot.spent;i++)stuck.game.shotTick(dt);
assert.ok(stuck.shot.spent && stuck.shot.linger>0);
const resumed=Game.load(stuck.game.save()),remaining=stuck.s.enemies.map(t=>t.hp);
for(let i=0;i<11;i++)resumed.shotTick(dt);
assert.deepEqual(resumed.state.enemies.map(t=>t.hp),remaining);
assert.equal(resumed.state.shots.length,0);
console.log('通过十二组原版动态箭路、逐物理步命中和回池、飞行重力，以及半步与中箭停留存档。');
