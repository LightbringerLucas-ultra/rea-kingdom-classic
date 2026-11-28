const assert=require('node:assert/strict'),Game=require('../game.js'),native=require('./original-vagrant-prelude.json');
const dt=native.fixedDelta,U=40;
for(const run of native.runs)for(const ref of run.actors){
  const g=new Game('vagrant-in-forest-clearing'),s=g.state;
  const at=world=>g.center+(world+4)*U;
  const p=s.people.find(p=>p.settler && Math.abs(p.x-at(ref.placedX))<.001);
  assert(p,'原机地图栅格上的开场流民出生点');
  s.people=[p];s.coins=[];s.enemies=[];
  p.wandering=true;p.goal=at(ref.firstTarget);p.vx=0;
  let frame=0,branches=[g];
  for(const [step,x,v,goal,moving] of ref.samples){
    while(frame<step){
      for(const game of branches){game.state.elapsed+=dt;game.marchPerson(game.state.people[0],dt);}
      frame++;
      if(frame===5)branches.push(Game.load(g.save()));
    }
    for(const game of branches){
      const person=game.state.people[0];assert(Math.abs(person.x-at(x))<U*.00002);
      assert(Math.abs(person.vx/U-v)<.00002);assert.equal(!!person.wandering,moving);
      if(Math.abs(v)>.001)assert.equal(person.dir,Math.sign(v));
    }
  }
  const until=g.state.elapsed;
  const firstGoal=p.goal;
  for(let i=0;i<480&&p.goal===firstGoal;i++){
    for(const game of branches){game.state.elapsed+=dt;game.marchPerson(game.state.people[0],dt);}
    if(i===35)branches.push(Game.load(g.save()));
  }
  const waited=g.state.elapsed-until;
  assert(p.goal!==firstGoal && waited>8.24 && waited<8.45,'走完才开始八秒休息与下次起步等待');
  if(ref.secondStartPhysicsStep!==null){
    const original=(ref.secondStartPhysicsStep-ref.restPhysicsStep)*dt;
    assert(Math.abs(original-waited)<.15);
  }
  for(const game of branches)assert.equal(game.state.people[0].goal,p.goal);
  // Replay recorded *orders* at measured times, without placing the actor on its
  // later recorded positions. Each run ends at its own last pre-play step.
  const clip=new Game('vagrant-preplay-orders'),sp=clip.state;
  const into=world=>clip.center+(world+4)*U;
  sp.coins=[];sp.enemies=[];
  const actor=sp.people.find(person=>person.settler && Math.abs(person.x-into(ref.placedX))<.001);
  sp.people=[actor];clip.planVagrant=()=>{};
  actor.wandering=false;actor.vx=0;
  for(let step=0;step<run.preludePhysicsSamples-1;step++){
    if(step===ref.startPhysicsStep || step===ref.secondStartPhysicsStep){
      actor.goal=into(step===ref.startPhysicsStep?ref.firstTarget:ref.secondTarget);
      actor.wandering=true;
    }
    sp.elapsed+=dt;clip.marchPerson(actor,dt);
  }
  assert(Math.abs(actor.x-into(ref.lastPrePlayX))<.00002*U,'两种可玩前持续时长都要重现');
}
{
  const g=new Game('vagrant-save-before-ground-walk'),p=g.state.people.find(p=>p.settler);
  g.state.coins=[];g.state.enemies=[];g.state.people=[p];
  // Old saves contain only the next wander time and the destination.
  p.goal=p.x-U*.2;p.wanderAt=g.state.elapsed+7;p.vx=0;
  const old=JSON.parse(g.save());delete old.people[0].wandering;delete old.people[0].fieldStep;
  const resumed=Game.load(old),who=resumed.state.people[0];
  resumed.marchPerson(who,.02);assert.equal(who.dir,-1);assert(who.wandering && who.vx<0);
  for(let i=0;i<90;i++){resumed.state.elapsed+=.02;resumed.peopleTick(.02);}
  assert.equal(who.action,'idle');assert.equal(who.dir,-1);
}
console.log('通过两次原机开场流民的出生点、逐物理步漫步、到达后停留和两个位置的存档继续。');
