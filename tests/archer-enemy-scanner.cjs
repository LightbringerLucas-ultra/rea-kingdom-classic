'use strict';
const assert=require('node:assert/strict');
const Game=require('../game.js');
const proof=require('./original-archer-enemy-scanner.json');
const g=new Game('archer-enemy-scanner'),s=g.state;
s.people=[];s.enemies=[];s.sites=[g.camp];
const p=g.person('archer',g.center,1);
const enemies=[1,3].map((hp,i)=>({id:g.id(),kind:'greed',hp,x:p.x+(i?9:4)*40,y:0,dir:1}));
s.enemies=enemies;
p.enemyScan.last=-1;
const [weaker,stronger]=enemies;
let observations=0;
for(const raw of proof.rows.filter(r=>r.startsWith('enemy-choice|'))){
  const [,sample,,time,refresh,label,,count]=raw.split('|');
  s.elapsed=Number(time);
  if(sample==='new-enemy-before-refresh')stronger.x=p.x+4.5*40;
  if(sample==='cached-but-out-of-range')stronger.x=p.x+13*40;
  if(sample==='used-list-before-refresh'){stronger.x=p.x+4.5*40;weaker.hp=4;}
  if(sample==='high-hp-above-ballistic-reach'){
    weaker.hp=1;stronger.hp=5;stronger.x=p.x+3*40;stronger.y=5.225*40;
    p.enemyScan.last=s.elapsed-1;
  }
  const target=g.archerEnemyTarget(p,p,true);
  assert.equal(target,label==='none'?null:label==='weaker'?weaker:stronger,sample);
  assert.equal(p.enemyScan.members.length,Number(count),sample);
  assert(Math.abs(p.enemyScan.last-Number(refresh))<.000002,sample);
  observations++;
}
assert.equal(observations,7);
// Retreat reads the same list without consuming it. A following full
// enumeration can still choose the stronger target, then empties the source slots.
stronger.y=0;s.elapsed+=1;
assert.equal(g.archerEnemyTarget(p,p,false),stronger);
assert.equal(g.archerEnemyTarget(p,p,true),stronger);
assert.equal(g.archerEnemyTarget(p,p,false),null);
assert.deepEqual(Game.load(g.save()).state.people[0].enemyScan,p.enemyScan);
const menu=g.save(true);assert.equal(JSON.parse(menu).people[0].enemyScan,undefined);
assert.deepEqual(Game.load(menu,true).state.people[0].enemyScan.members,[]);
console.log('弓手7次原机敌人查询、半秒刷新、目标血量、弹道及逃跑共用缓存通过。');
