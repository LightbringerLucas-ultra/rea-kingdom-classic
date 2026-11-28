const assert=require('node:assert/strict');
const Game=require('../game.js');
const recorded=require('./original-recorded-bow.json');
const fixedStep=.02;
const possiblePhases=[0,1/150,2/150].filter(phase=>recorded.samples.every(([frame],i)=>
  Math.floor((phase+frame/recorded.rate+1e-9)/fixedStep)===recorded.physicsStepsSinceStart[i]));
assert.equal(possiblePhases.length,1);
function recruitedAt(relativeX,matchPhysics=false){
  const g=new Game('original-route-1020',require('./original-runtime-samples.json').routes[0].recordedBlockOrder),s=g.state,p=s.player,dt=1/recorded.rate;
  const tick=(input={})=>g.step(dt,input);
  function walkTo(x){
    for(let frame=0;frame<5000;frame++){
      const v=p.rideMotion?.velocity||0,dx=x-p.x;
      if(Math.abs(dx)<2 && !v)return;
      let brake=0,speed=Math.abs(v);
      while(speed>.18973666){speed-=.18973666;brake+=speed*.02*40;}
      const aim=dx-Math.sign(v)*brake;
      tick({move:Math.abs(aim)>1.6?Math.sign(aim):0});
    }
    throw Error('无法停到记录的起点');
  }
  function hold(frames,input={}){for(let i=0;i<frames;i++)tick(input);}
  hold(240,{move:1});walkTo(g.center);assert.equal(p.coins,10);
  hold(50,{pay:true});hold(12);
  for(let i=0;i<2;i++){
    const beggar=s.people.filter(a=>a.role==='vagrant').sort((a,b)=>Math.abs(a.x-g.center)-Math.abs(b.x-g.center))[0];
    walkTo(beggar.x);hold(2,{pay:true});hold(23);
  }
  const shop=s.sites.find(b=>b.kind==='bow');
  walkTo(shop.x+relativeX*40);
  if(matchPhysics){
    // Wait without moving for the same relative sequence of 50 Hz physics
    // updates seen in all 27 recorded native samples at this 30 Hz frame rate.
    for(let frame=0;frame<12;frame++){
      const m=p.rideMotion;
      if(!m.target && !m.velocity && Math.abs(m.phase-possiblePhases[0])<1e-7)break;
      tick();
    }
    assert(Math.abs(p.rideMotion.phase-possiblePhases[0])<1e-7 && !p.rideMotion.velocity);
  }
  assert.equal(s.tutorial.step,2);assert.equal(p.coins,7);
  return {g,s,p,shop,dt,tick};
}
const samples=recorded.samples;
const {s,p,shop,dt,tick}=recruitedAt(samples[0][1]/1000,true);
let i=0,maxPositionError=0;
const observations=[];
for(let frame=0;frame<=samples.at(-1)[0];frame++){
  if(i+1<samples.length && samples[i+1][0]===frame)i++;
  const [observed,relative,move,pay,originalWallet,phase]=samples[i];
  if(frame===observed){
    const x=(p.x-shop.x)/40;
    maxPositionError=Math.max(maxPositionError,Math.abs(relative/1000-x));
    observations.push({frame,originalWallet,wallet:p.coins,phase,studyPhase:s.tender?.phase||'none',originalX:relative/1000,x});
  }
  tick({move,pay:!!pay});
}
// The approach stops by coasting, within its two-pixel arrival tolerance.
const startError=observations[0].x-observations[0].originalX;
assert(Math.abs(startError)<2/40);
const maxTravelError=Math.max(...observations.map(row=>Math.abs(row.x-row.originalX-startError)));
assert(maxTravelError<.005);
const phases={None:'none',Holding:'holding',Transaction:'paying',Cancelling:'cancelling',Completed:'complete'};
for(const sample of observations){
  assert.equal(sample.wallet,sample.originalWallet,'弓摊第 '+sample.frame+' 帧钱包');
  assert.equal(sample.studyPhase,phases[sample.phase],'弓摊第 '+sample.frame+' 帧付款阶段');
}
let after=0;
while(after<1200 && !s.people.some(a=>a.role==='archer')){tick();after++;}
const result={startError,maxTravelError,maxPositionError,wallet:p.coins,bowSold:s.tutorial.done.includes('buyBow'),archers:s.people.filter(a=>a.role==='archer').length,secondsToArcher:(samples.at(-1)[0]+1+after)*dt,observations};
assert(result.bowSold && result.archers===1);
module.exports=result;
if(require.main===module)console.log({maxPositionError,wallet:p.coins,bowSold:result.bowSold,archers:result.archers,secondsToArcher:result.secondsToArcher,last:observations.at(-1)});

const road=require('./original-road-drop.json');
function dropAtRoadside(waitForClearRoad){
  const roadside=recruitedAt(road.xFromBow),{g,p,s,tick}=roadside;
  if(waitForClearRoad){
    // The recorded rider personally recovered all three coins. As in regular
    // play, wait at the same spot for both residents to walk out of reach.
    const clear=()=>s.people.filter(n=>n.settler).every(n=>Math.abs(n.x-p.x)>6*40);
    for(let f=0;f<30*180 && !clear();f++)tick();
    assert(clear());assert.equal(p.coins,7);
  }
  const changes=[[0,p.coins]],receipts=[];
  const collect=g.collectFieldCoin.bind(g);
  g.collectFieldCoin=(coin,owner)=>{
    receipts.push([owner===p?'king':owner.role,coin.taxPayer?'tax':coin.droppedByPlayer?'drop':'other']);
    return collect(coin,owner);
  };
  let inputIndex=0;
  for(let frame=0;frame<road.lastFrame;frame++){
    if(inputIndex+1<road.input.length && road.input[inputIndex+1][0]===frame)inputIndex++;
    tick({pay:!!road.input[inputIndex][1]});
    assert.equal(s.tender,null);
    if(p.coins!==changes.at(-1)[1])changes.push([frame+1,p.coins]);
  }
  return {changes,receipts};
}
const occupied=dropAtRoadside(false);
assert.deepEqual(occupied.receipts.slice(0,2),[['citizen','drop'],['king','tax']]);
const {changes,receipts}=dropAtRoadside(true);
assert.deepEqual(receipts,[['king','drop'],['king','drop'],['king','drop']]);
if(require.main===module)console.log('弓摊外投币与捡回',changes);
assert.deepEqual(changes,road.wallet);
result.roadCoins=changes;
