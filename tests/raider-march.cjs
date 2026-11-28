const assert=require('node:assert/strict');
const Game=require('../game.js'),original=require('./original-raider-march.json');
const unit=40;
let maxPosition=0,maxSpeed=0,count=0;
for(const sample of original.trials){
  let game=new Game('march-'+sample.name),s=game.state;
  game.skipTutorial();
  s.coins=[];s.tools=[];s.people=[];s.enemies=[];s.waves=[];s.sites=[game.camp];
  const sign=sample.name==='west'?1:-1;
  // The original coin carrier was at x=-13, west of the camp, already running left.
  const origin=game.center-(sample.name==='limited'?1:sign)*35*unit;
  s.player.x=game.center;
  let actor={id:game.id(),kind:'greed',x:origin,y:0,hp:1,maxHp:1,home:origin+sign*100*unit,side:-sign,dir:sign,cooldown:0};
  s.enemies.push(actor);game.startRaiderMarch(actor);
  assert(actor.march.multiplier>=.2 && actor.march.multiplier<=.7);
  actor.march.multiplier=sample.multiplier;
  actor.march.time=sample.start*original.step;
  if(sample.name==='limited')actor.loot='coin';
  for(const [frame,x,v] of sample.positions){
    game.enemyTick(original.step);
    maxPosition=Math.max(maxPosition,Math.abs((actor.x-origin)/unit-x));
    maxSpeed=Math.max(maxSpeed,Math.abs(actor.vx/unit-v));count++;
    if(frame===63 || frame===195){
      game=Game.load(game.save());s=game.state;actor=s.enemies.find(a=>a.id===actor.id);
    }
  }
}
assert(maxPosition<.002 && maxSpeed<.000001,JSON.stringify({maxPosition,maxSpeed}));
console.log('通过两侧自然行军、带赃撤退、出门慢步与中途读档。',{count,maxPosition,maxSpeed});
const play=require('./first-night/replay-opening.cjs');
const input=require('./first-night/original-input.json');
const results=play('recorded-start');
function road(frame){
  const actual=input.actors.find(row=>row[0]===frame)[4].map(t=>t[1]).sort((a,b)=>a-b);
  const study=results.actorComparisons.find(row=>row.f===frame).positions.raiders;
  assert.equal(actual.length,2);assert.equal(study.length,2);
  return {actual,study};
}
const early=road(5400),late=road(7200);
for(let side=0;side<2;side++){
  const travel=late.study[side]-early.study[side],native=late.actual[side]-early.actual[side];
  assert(Math.abs(travel-native)<1,'首夜这 60 秒内的实际行军路程');
  assert(Math.abs(late.study[side]-late.actual[side])<3,'两只怪的首夜接近位置');
}
