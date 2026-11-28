const assert=require('node:assert/strict');
const Game=require('../game.js');
const native=require('./worker-frame-sample.json');

function replay(useNativeFrames,reloadAt=[]) {
  let game=new Game('original-route-8201');
  const s=game.state;
  game.skipTutorial();
  s.people=[];s.coins=[];s.time=.25;s.phase='day';game.camp.level=1;
  s.tutorialDone=false;
  s.tutorial={step:6,done:['fire','recruits','buyBow','archer','buyHammer','builder'],finalAt:null};
  const x=world=>game.center+(world-native.campX)*40;
  let wall=s.sites.find(b=>b.kind==='wall' && b.x===x(native.wallX));
  let worker=game.person('builder',x(native.workerX));
  worker.workOffset=native.workOffset;
  s.workerFixedRemainder=native.scaledTime-native.fixedTime;
  s.player.x=wall.x;
  game.pay(game.interaction(),true);
  assert.equal(worker.workStage,'queued');
  const positions=new Map(native.positions.map(([f,x,vx])=>[f,[x,vx]]));
  const updates=useNativeFrames?native.frameDeltas:Array(60*25).fill(1/60);
  const hammers=[], frames=[], errors=[];
  let walkFrame,workFrame,runFrame,elapsed=0,last=0;
  for(const [i,dt] of updates.entries()){
    const frame=native.firstFrame+i+1;
    if(reloadAt.includes(frame-1)){
      game=Game.load(game.save());
      wall=game.state.sites.find(b=>b.id===wall.id);
      worker=game.state.people.find(p=>p.id===worker.id);
    }
    game.step(dt,{});elapsed+=dt;
    if(walkFrame===undefined && worker.workStage==='walking')walkFrame=frame;
    if(workFrame===undefined && worker.workStage==='working')workFrame=frame;
    const count=wall.level?10:Math.round((wall.totalWork-wall.build)/.7);
    if(count!==last){hammers.push(elapsed);frames.push(frame);last=count;}
    if(useNativeFrames && positions.has(frame)){
      const [expectedX,expectedVx]=positions.get(frame);
      const gameX=(worker.x-game.center)/40+native.campX;
      errors.push([frame,Math.abs(expectedX-gameX),Math.abs(expectedVx-(worker.vx||0)/40)]);
    }
    if(wall.level && game.state.tutorial.step===8){runFrame=frame;break;}
  }
  return {walkFrame,workFrame,runFrame,hammers,frames,errors};
}

const match=replay(true), steady=replay(false);
const resumed=replay(true,[native.firstFrame,native.walkingFrame+32,native.hammerFrames[2],native.hammerFrames.at(-1)]);
assert.deepEqual(resumed,match);
assert.equal(match.walkFrame,native.walkingFrame);
assert.equal(match.workFrame,native.workingFrame);
assert.deepEqual(match.frames,native.hammerFrames);
assert.equal(match.runFrame,native.runFrame);
assert.equal(match.runFrame,match.frames.at(-1)+1);
for(const [frame,xError,speedError] of match.errors){
  assert(xError<.001,'position '+frame+': '+xError);
  assert(speedError<.001,'speed '+frame+': '+speedError);
}
for(const [i,seconds] of match.hammers.entries()){
  assert(Math.abs(seconds-native.nativeSeconds[match.frames[i]])<.0001);
}
assert.equal(steady.hammers.length,10);
// A worker with currentWork remains occupied until the stroke series finishes.
// Auto-build worksites have their own coroutine and accept no builders.
const jobs=new Game('original-route-1020');
jobs.skipTutorial();jobs.camp.level=1;jobs.state.people=[];
const busy=jobs.person('builder',jobs.center),w1=jobs.site('tower',jobs.center),
  w2=jobs.site('tower',jobs.center+160),auto=jobs.site('keepScaffold',jobs.center-40);
busy.workOffset=0;jobs.beginAutoBuild(auto,10);
w1.build=w1.totalWork=1.4;jobs.refreshBuilderOrders();
for(let i=0;i<12;i++)jobs.step(1/60,{});
assert.equal(busy.workStage,'working');
const legacy=JSON.parse(jobs.save());
const savedHand=legacy.people.find(p=>p.id===busy.id);
delete savedHand.workStage;delete savedHand.hammerRemaining;
savedHand.hammerTime=.45;
const upgraded=Game.load(legacy);
const restored=upgraded.state.people.find(p=>p.id===busy.id);
assert.equal(restored.workStage,'working');
assert(Math.abs(restored.hammerRemaining-.25)<1e-9);
assert.equal(restored.workX,savedHand.workX);
w2.build=w2.totalWork=1.4;jobs.refreshBuilderOrders();
assert.equal(busy.task,w1.id);
const extra=jobs.person('builder',jobs.center+160);jobs.refreshBuilderOrders();
assert.equal(extra.task,w2.id);
for(let i=0;i<160;i++)jobs.step(1/60,{});
assert.equal(w1.level,1);assert.equal(w2.level,1);
assert(auto.build>0 && !jobs.state.people.some(p=>p.task===auto.id));
console.log('PASS 原机逐帧首墙：接单、到位、十锤和完工帧一致。',
  {native:match.hammers.at(-1),steady60Hz:steady.hammers.at(-1)});
