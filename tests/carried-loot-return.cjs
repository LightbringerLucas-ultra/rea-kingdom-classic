'use strict';
const assert=require('node:assert/strict');
const Game=require('../game.js');
const native=require('./original-carried-loot-return.json');
const U=40,dt=1/native.renderHz;
const coordinate=(g,x)=>g.center+(x-native.campX)*U;
const nativeX=(g,x)=>(x-g.center)/U+native.campX;
function removeEasternGates(g,pending=false){
  for(const gate of g.state.sites.filter(b=>b.kind==='portal' && b.side===1)){
    gate.hp=0;gate.level=0;gate.collapsePending=pending;
  }
}
function setup(trial){
  const g=new Game('carried-loot-return');
  g.skipTutorial();
  const s=g.state;
  s.sites=[g.camp];s.people=[];s.tools=[];s.coins=[];s.enemies=[];s.waves=[];s.shots=[];
  s.player.x=g.center;s.outerPortalX={};
  for(const gate of native.portals){
    const x=coordinate(g,gate.x), side=Math.sign(gate.x-native.campX);
    if(gate.outer)s.outerPortalX[side]=x;
    else s.sites.push({id:g.id(),kind:'portal',x,side,hp:100,level:1});
  }
  const first=trial.firstRetreat;
  if(first.frame>native.eastHPZeroFrame)removeEasternGates(g,first.frame<native.eastUnregisteredFrame);
  if(first.frame>native.hiddenRemovedFrame)delete s.outerPortalX[1];
  const x=coordinate(g,trial.pickupX),home=coordinate(g,trial.originGateX),side=Math.sign(home-g.center);
  const e={id:g.id(),kind:'greed',x,y:0,hp:1,maxHp:1,home,side,dir:-side,cooldown:0,lootScanIn:0};
  s.enemies.push(e);g.startRaiderMarch(e);
  e.march.multiplier=(Math.abs(trial.movingSpeedAtStart)+.12)/2.8;
  const parcel=trial.carry==='coin'?g.coin(x+.04*U,0,0,false,.3*U,0):
    {id:g.id(),kind:'bow',x:x+.04*U,stock:1,side};
  if(trial.carry==='bow')s.tools.push(parcel);
  g.enemyTick(dt);
  assert.equal(e.loot,trial.carry);assert(parcel.taken || parcel.stock===0);
  return {g,e};
}
function tick(g){g.enemyTick(dt);g.shotTick(dt);}
function assertExit(g,e,expected){
  if(expected==null){
    assert.equal(e.lootExit.goal,undefined);
    assert.equal(e.lootExit.side,Math.sign(e.x-g.center));
  }else assert.equal(nativeX(g,e.lootExit.goal),expected);
}
function untilGone(g,e,limit=1700){
  let n=0;while(g.state.enemies.includes(e) && n<limit){tick(g);n++;}
  assert(!g.state.enemies.includes(e),'carrier must leave the scene');
  return n;
}
let maxPositionError=0,maxFrames=0;
const rows=[];
for(const trial of native.trials){
  const {g,e}=setup(trial),first=trial.firstRetreat,last=trial.departure;
  assert(first.holdingActualItem && last.itemInactiveAfterward);
  tick(g);assertExit(g,e,first.goalX);
  const slot=e.carriedCoinSlot;
  const progress=native.eastUnregisteredFrame-first.frame;
  let frames=0;
  if(trial.label==='long-carry'){
    for(;frames<progress;frames++)tick(g);
    removeEasternGates(g);assertExit(g,e,first.goalX);
  }
  frames+=untilGone(g,e);
  assert(!g.state.coins.some(c=>!c.taken) && !g.state.tools.some(t=>t.stock>0));
  if(slot!=null)assert(g.state.coinPool.free.includes(slot));
  const x=nativeX(g,e.x),error=Math.abs(x-last.lastX);
  const frameError=Math.abs(frames-(last.frame-first.frame));
  maxPositionError=Math.max(maxPositionError,error);maxFrames=Math.max(maxFrames,frameError);
  rows.push([trial.label,Number(x.toFixed(3)),Number(error.toFixed(3)),frames,frameError]);
  if(first.goalX!=null)assert(Math.abs(x-first.goalX)<=1/16);
  else assert(Math.abs(frames*dt-20)<.1);
}
// A running retreat keeps its chosen coordinate after both gates leave the registry.
// A genuine new process with the same save selected the outer spawner anew.
for(const sample of native.nativeSave.restored){
  const trial=native.trials.find(t=>t.label===sample.label);
  const {g,e}=setup(trial);tick(g);assertExit(g,e,sample.savedGoalX);
  removeEasternGates(g);e.x=coordinate(g,sample.savedX);
  const raw=g.saveForMenu(),slot=e.carriedCoinSlot;
  for(const [reload,expected] of [[Game.load,sample.savedGoalX],[Game.loadMenuSave,sample.loadedGoalX]]){
    const resumed=reload(raw),actor=resumed.state.enemies.find(a=>a.id===e.id);
    assert(Math.abs(nativeX(resumed,actor.x)-sample.loadedX)<1e-8);
    assert.equal(actor.loot,sample.item);assert.equal(actor.carriedCoinSlot,slot);
    tick(resumed);assertExit(resumed,actor,expected);
    untilGone(resumed,actor);
    const x=nativeX(resumed,actor.x);
    assert(Math.abs(x-expected)<.07);
    if(reload===Game.loadMenuSave)assert(Math.abs(x-sample.departedX)<.1 && sample.arrivedWithItem);
  }
  const old=JSON.parse(raw);
  delete old.enemies.find(actor=>actor.id===e.id).lootExit;
  const legacy=Game.load(old),actor=legacy.state.enemies.find(a=>a.id===e.id);
  tick(legacy);assertExit(legacy,actor,sample.loadedGoalX);
  assert.equal(actor.loot,sample.item);assert.equal(actor.carriedCoinSlot,slot);
}
{
  const {g,e}=setup(native.trials.find(t=>t.label==='no-east-bow'));
  for(let i=0;i<180;i++)tick(g);
  const resumed=Game.load(g.save()),actor=resumed.state.enemies.find(a=>a.id===e.id);
  assert.equal(actor.lootExit.remaining,e.lootExit.remaining);
  assert.equal(untilGone(g,e),untilGone(resumed,actor));
  assert.equal(actor.x,e.x);
}
assert(maxPositionError<.07 && maxFrames<=1,'离场位置和耗时需与原版物理取样相符');
console.log('持币、持弓撤退与原版八例逐项核对。',rows,{maxPositionError,maxFrames});
