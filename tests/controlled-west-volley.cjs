const assert=require('node:assert/strict');
const Game=require('../game.js');
const ref=require('./original-controlled-west-volley.json');
const surfaces=require('./original-arrow-surfaces.json');

assert.equal(ref.scenario,'controlled-west-sortie');
assert.equal(ref.build,1062187);
assert.equal(ref.captain.side,'Left');
assert.equal(ref.captain.escorts,2);
assert(ref.captain.canCharge);
assert.deepEqual(ref.gate.selectedByCharge,['Charge',-146,0]);
assert.deepEqual(ref.hits.map(h=>[h[4],h[8]]),[[100,99],[99,98],[98,97],[97,96]]);
assert.equal(ref.final.hits,4);
assert.equal(ref.final.hp,96);
assert.equal(ref.final.shots,4);
assert.equal(ref.final.shots,ref.launches.length);
assert.equal(new Set(ref.launches.map(row=>row[2])).size,2);
const flights=new Map(ref.launches.map(shot=>[shot[0],shot]));
assert.equal(flights.size,ref.launches.length);
const U=40, dt=1/30;
function scene(seed){
  const g=new Game(seed);g.skipTutorial();const s=g.state;
  s.sites=[g.camp];
  for(const key of ['people','enemies','animals','coins','shots','waves','parties'])s[key]=[];
  const at=x=>g.center+(x+4)*U;
  const gate=g.site('portal',at(ref.gate.position[0]),1,-1);
  gate.hp=gate.maxHp=ref.gate.startingHp;gate.y=ref.gate.position[1]*U;
  const far=g.site('portal',at(-198),1,-1);far.hp=far.maxHp=100;
  s.raidDay=s.day;s.raidSchedule=[];
  return {g,s,at,gate,far};
}
const replay=scene('controlled-west-native-trajectories');
for(const [id,contactFrame,contactX,,before,damageFrame,source,amount,after,contactShooter,damageShooter] of ref.hits){
  const [,launchFrame,owner,startX,startY,ix,iy,mass,gravityScale,perfect,targetX]=flights.get(id);
  assert.equal(owner,contactShooter);assert.equal(owner,damageShooter);
  assert(launchFrame<contactFrame && contactFrame===damageFrame);
  assert(ix<0 && startX>contactX && contactX>targetX);
  assert.equal(targetX,ref.gate.position[0]);
  assert.equal(source,'Arrow');assert.equal(amount,1);
  assert.equal(replay.gate.hp,before);
  replay.g.launch(replay.at(startX),(startY-surfaces.standingY)*U,replay.gate,'arrow',amount,owner,perfect);
  const shot=replay.s.shots.at(-1);
  // These four observed arrows retained their colliders and struck the gate.
  Object.assign(shot,{fallsInWater:false,vx:ix*U/mass,vy:iy*U/mass,gravityScale});
  for(let i=0;i<125&&!shot.spent;i++)replay.g.shotTick(surfaces.fixedStep);
  assert.deepEqual(shot.hitIds,[replay.gate.id]);assert.equal(replay.gate.hp,after);
}
assert.equal(replay.far.hp,100);

// Independently run the study's west-facing party with its own aiming and physics.
const {g,s,at,gate,far}=scene('controlled-west-learning-party');
const knight=g.person('knight',at(ref.captain.position[0]),-1);
const guards=[.4,.78].map(gap=>g.person('archer',knight.x+gap*U,-1));
for(const guard of guards){guard.knightId=knight.id;guard.knightRoster=true;guard.followGap=.7*U;}
g.site('standard',knight.x,1,-1);g.expedition(-1);
assert.equal(s.parties[0].portal,gate.id);
assert(guards.every(a=>a.party===knight.party));
const owners=new Set(guards.map(a=>a.id));const shots=new Map();
for(let i=0;i<1200 && gate.hp>ref.final.hp;i++){
  g.step(dt);
  for(const p of s.shots)if(owners.has(p.owner) && p.target===gate.id && !p.spent){
    assert(p.vx<0);
    shots.set(p.id,p);
  }
}
assert(gate.hp<=ref.final.hp);
assert(Array.from(shots.values()).filter(p=>p.hitIds.includes(gate.id)).length>=4);
assert.equal(far.hp,100);
console.log('通过受控西征四次命中，原机箭矢的出生方向、碰撞及逐次扣血，与学习版西向骑队的独立射击。');
