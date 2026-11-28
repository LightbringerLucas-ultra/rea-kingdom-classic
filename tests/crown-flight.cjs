const assert=require('node:assert/strict');
const physics=require('../crown.js');
const Game=require('../game.js');
const reference=require('./original-crown-flight.json');
const U=40;
for(const trial of reference.runs){
  const [sx,sy,vx,vy]=trial.launch;
  const rider={x:0,dir:1},c=physics.create(rider,vx*U,vy*U);
  assert.equal(c.x/U,sx);assert.equal(c.y/U,sy);
  let step=0,maxPosition=0,maxAngle=0,maxHoverX=0;
  for(const [frame,x,y,, ,angle] of trial.flight){
    while(step<frame){physics.advance(c,.02);step++;}
    if(c.rest || (trial.firstKinematicObserved!==null && step>=trial.firstKinematicObserved))break;
    maxPosition=Math.max(maxPosition,Math.abs(c.x/U-x),Math.abs(c.y/U-y));
    if(angle!==null)maxAngle=Math.max(maxAngle,Math.abs(c.angle*180/Math.PI-angle));
  }
  assert(maxPosition<.003,trial.name+' position '+maxPosition);
  assert(maxAngle<.5,trial.name+' rotation '+maxAngle);
  for(const [frame,x,y] of trial.hover){
    while(step<frame){physics.advance(c,.02);step++;}
    assert(c.rest && c.landed);
    maxHoverX=Math.max(maxHoverX,Math.abs(c.x/U-x));
    assert(y>=.424 && y<=.626 && c.y/U>=.424 && c.y/U<=.626);
  }
  // Coroutines resume on display frames in Unity. The independent fixed-step
  // game freezes between adjacent reference landing positions at this scale.
  assert(maxHoverX<.06,trial.name+' resting x '+maxHoverX);
  console.log('皇冠',trial.name,{maxPosition,maxAngle,maxHoverX,firstContact:c.contactStep});
}
const game=new Game('reclaim-on-road');game.skipTutorial();
const s=game.state,p=s.player;
p.dir=1;p.crowned=false;p.x=game.center;
s.crown=physics.create(p,160,160);
p.x-=600;
let reloaded;
for(let i=0;i<53;i++)game.coinTick(.02);
assert(s.crown.landed);
reloaded=Game.load(game.save());
for(let i=0;i<90;i++){game.coinTick(.02);reloaded.coinTick(.02);}
for(const key of ['x','y','angle','age'])assert(Math.abs(s.crown[key]-reloaded.state.crown[key])<1e-8,key);
p.x=s.crown.x;game.coinTick(.02);
assert(!s.crown && s.returningCrown && !p.crowned);
for(let i=0;i<10;i++)game.coinTick(.02);
assert(Math.abs(s.returningCrown.x-(p.x+.0625*U))<.001);
reloaded=Game.load(game.save());
for(let i=0;i<41;i++){game.coinTick(.02);reloaded.coinTick(.02);}
assert(p.crowned && reloaded.state.player.crowned && !s.returningCrown && !reloaded.state.returningCrown);
console.log('通过皇冠抛物、反弹、悬停、返回骑手和中途读档。');
