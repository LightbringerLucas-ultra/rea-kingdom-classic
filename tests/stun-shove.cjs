const assert=require('node:assert/strict'),Game=require('../game.js'),native=require('./original-stun-shove.json');
function hit(name, trial){
  const game=new Game('horizontal-knockback');game.skipTutorial();
  const s=game.state;s.people=[];s.enemies=[];s.tools=[];s.coins=[];s.animals=[];s.waves=[];s.sites=[game.camp];
  const x=game.center+800,p=game.person('archer',x,1);p.held=0;
  const face=name==='movingLeft'?1:trial.direction;
  s.enemies=[{id:game.id(),kind:'greed',x,home:s.width-100,y:0,side:1,hp:1,maxHp:1,dir:face,vx:name==='movingLeft'?-40:0,cooldown:0}];
  // Supply the native independent force and timeout before the normal damage handler runs.
  const random=game.random,impact=game.impactRandom;
  game.impactRandom=()=>Math.abs(trial.initialVX)*Math.SQRT2-4.5;
  game.random=()=>(trial.duration-1.5)/1.5;
  game.enemyTick(1/30);game.random=random;game.impactRandom=impact;
  assert.equal(p.role,'citizen');assert.equal(p.dir,-trial.direction);
  assert(Math.abs(p.shove.vx-trial.initialVX)<1e-8);
  s.enemies=[];
  return {game,p,s,x};
}
let maxError=0,maxY=0;const landingDistance={};
for(const [name,trial] of Object.entries(native.cases)){
  const {game,p,x}=hit(name,trial);
  let step=0;
  let landed,original;
  for(const [fixed,dx,dy,grounded] of trial.positions){
    while(step<fixed){game.peopleTick(native.step);step++;}
    maxError=Math.max(maxError,Math.abs((p.x-x)/40-dx));
    maxY=Math.max(maxY,Math.abs((p.shove?.lift??0)-dy));
    if(grounded)original??=fixed;
    if(p.shove && fixed*native.step+1e-7>=p.shove.groundedAt)landed??=fixed;
  }
  landingDistance[name]=landed-original;
}
assert(maxError<.00002,'collision center error '+maxError);
assert(maxY<.008,'vertical physics error '+maxY);
assert(Object.values(landingDistance).every(frames=>frames===0),JSON.stringify(landingDistance));
const results={};
for(const name of ['coinOrigin','coinEnd','bowOrigin','bowEnd']){
  const trial=native.cases[name],{game,p,s,x}=hit(name,trial);
  s.tools=[];const itemX=x+trial.itemOffset*40;
  if(name.startsWith('bow'))s.tools.push({id:game.id(),kind:'bow',x:itemX,stock:1,side:1});
  else {const coin=game.coin(itemX,0,0,true,0,0);coin.fieldSettled=true;coin.friendlyClaimedByRider=true;}
  const expected=trial.receiptFrame!==null;
  let at,wake,hadItem=false;
  for(let step=1;step<240;step++){
    game.step(1/60,{});
    if(!p.stunned)wake??=step;
    if(p.role==='archer'||p.held>0){hadItem=true;at??=step;}
    if(p.stunned)assert(!hadItem);
    if(wake && (expected&&hadItem||step-wake>=20))break;
  }
  assert.equal(hadItem,expected,name);assert(Math.abs(wake-trial.wakeFrame)<=2,name+' wake');
  if(expected)assert(Math.abs((at-wake)-(trial.receiptFrame-trial.wakeFrame))<=2,name+' receipt');
  results[name]=[wake,at??null];
}
const sample=native.cases.coinEnd;
const {game,p}=hit('coinEnd',sample);game.state.tools=[];
const seed=game.state.rng;
const draws=Array.from({length:12},()=>game.impactRandom());
assert.equal(game.state.rng,seed,'impact variation consumed the ordinary game RNG');
assert(new Set(draws).size===draws.length && draws.every(u=>u>=0&&u<1));
for(const count of [2,7,13,21,36,52,80]){
  const baseline=Game.load(game.save());for(let i=0;i<count;i++)baseline.step(1/60,{});
  const restored=Game.load(baseline.save());const victim=restored.state.people.find(q=>q.id===p.id);
  for(let i=0;i<40;i++){baseline.step(1/60,{});restored.step(1/60,{});}
  const original=baseline.state.people.find(q=>q.id===p.id);
  assert.equal(victim.x,original.x);assert.equal(restored.state.rng,baseline.state.rng);
  assert.equal(restored.impactRandom(),baseline.impactRandom());assert.deepEqual(JSON.parse(restored.save()),JSON.parse(baseline.save()));
}
console.log('原版七次击退的碰撞中心和高度、两组弓币起点终点对照、朝向与速度冲突、七个读档时点通过。',JSON.stringify({maxError,maxY,landingDistance,results}));
