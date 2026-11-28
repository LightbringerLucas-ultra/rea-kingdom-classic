const assert=require('node:assert/strict');
const Game=require('../game.js');
const native=require('./original-worker-slots.json');
const U=40;
function scene(){
  const game=new Game('wall-work-capacity');
  game.skipTutorial();game.camp.level=1;
  const s=game.state;s.people=[];s.enemies=[];s.waves=[];s.time=.25;
  const wall=s.sites.find(b=>b.kind==='wall' && b.side===1);
  return {game,wall};
}
function worker(game,wall,observed){
  const worker=game.person('builder',wall.x+observed.startOffset*U,1);
  worker.workOffset=observed.workPositionOffset;game.refreshBuilderOrders();
  return worker;
}
function order(game,wall){
  game.state.player.x=wall.x;
  game.pay(game.interaction(),true);
  // The browser model stores 0.7 work units per hammer stroke.
  assert.equal(wall.totalWork/.7,native.buildPoints);
}
function count(game,wall){
  return game.state.people.filter(p=>p.workSiteId===wall.id && p.workStage==='working').length;
}
function until(game,condition){
  for(let i=0;i<900 && !condition();i++)game.step(1/60);
  assert(condition(),'expected work phase was never reached');
}
// Three people already available when one new wall is ordered receive two jobs.
{
  const {game,wall}=scene();
  for(const person of Object.values(native.workers))worker(game,wall,person);
  order(game,wall);
  assert.equal(game.state.people.filter(p=>p.task===wall.id).length,2);
  let maximum=0;
  until(game,()=>{maximum=Math.max(maximum,count(game,wall));return wall.level===1;});
  assert.equal(maximum,2);
}
// Original build 1062187, Wall1: one incumbent and two successive claimants
// to the same free slot. Its original worker continues the valid earlier order.
{
  const {game,wall}=scene(),original=worker(game,wall,native.workers.original);
  order(game,wall);const nearby=worker(game,wall,native.workers.near);
  until(game,()=>nearby.workStage==='working');
  assert.equal(original.workStage,'walking');
  const newest=worker(game,wall,native.workers.newcomer);
  assert.equal(original.task,wall.id);assert.equal(newest.task,wall.id);
  until(game,()=>count(game,wall)===3);
  const activeAt=wall.build;
  until(game,()=>wall.build<activeAt);
  assert.equal(count(game,wall),3,'all three remain engaged beyond their first stroke');
  until(game,()=>wall.level===1);
  assert.equal(wall.build,0);
  const finishing=()=>game.state.people.filter(p=>p.workStage==='finishing');
  const remaining=[finishing().length];
  const endedAt=game.state.elapsed;
  const next=game.site('tower',game.center);next.build=next.totalWork=7;
  game.refreshBuilderOrders();
  assert(finishing().every(p=>p.task===wall.id));
  until(game,()=>{
    if(remaining.at(-1)!==finishing().length)remaining.push(finishing().length);
    return !finishing().length;
  });
  assert.deepEqual(remaining,native.frames.filter(row=>row[2]===native.buildPoints).map(row=>row[3]));
  assert(game.state.elapsed>endedAt && game.state.elapsed-endedAt<.75);
  assert.equal(wall.level,1);assert.equal(wall.build,0);
}
console.log('通过：普通木墙发两张工单，补派后可三人施工；第十锤完工，另外两人分别收锤才重新接单。');
