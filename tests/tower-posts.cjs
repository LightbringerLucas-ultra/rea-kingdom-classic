'use strict';
const assert=require('node:assert/strict'),Game=require('../game.js'),posts=require('../tower-posts.js');
const evidence=require('./original-tower-posts.json'),U=40;
for(const side of [-1,1])for(const level of [1,2,3,4]){
  const g=new Game('tower-posts'),s=g.state;
  g.skipTutorial();s.people=[];s.animals=[];s.enemies=[];s.kingdomSafe=false;
  const tower={id:g.id(),kind:'tower',side,level,x:g.center+side*5*U};
  s.sites=[g.camp,tower];
  const candidates=Array.from({length:4},()=>g.person('archer',tower.x,side));
  const prefab=evidence.prefabSlots['Tower'+level],count=Object.keys(prefab).length;
  assert.equal(posts.capacity(level),count);g.plan();
  assert.equal(candidates.filter(a=>a.station===tower.id).length,count);
  for(let i=0;i<24 && candidates.some(a=>a.station&&!posts.position(s,a));i++)g.step(1/30);
  for(const [rank,a] of candidates.entries()){
    const actual=posts.position(s,a);
    if(rank>=count){assert.equal(actual,null);continue;}
    const [dx,y]=prefab['Guard Position '+(rank+1)];
    assert.deepEqual(actual,{x:tower.x+side*dx*U,y:(y-.875)*U});
    const enemy={id:g.id(),kind:'greed',x:actual.x+30*side,y:0,hp:10};
    s.enemies=[enemy];a.timer=0;a.enemyScan.last=s.elapsed-.5;g.soldierTick(a,0,1/30);
    assert.equal(a.aim.target,enemy.id);assert.equal(a.aim.direction,side);
    const resumed=Game.load(g.save()),archer=resumed.state.people.find(p=>p.id===a.id);
    for(let i=0;i<14;i++)resumed.soldierTick(archer,0,1/30);
    const shot=resumed.state.shots.at(-1);
    assert.equal(shot.x,actual.x+side*.15*U);assert.equal(shot.y,actual.y+.4*U);
    assert.equal(shot.sourceX,actual.x);
  }
}
const seenSides=new Set();
for(const row of evidence.guardHoldersAtContinue){
  const dx=row.root[0]-row.baseX;
  const [expectedX,expectedY]=evidence.prefabSlots.Tower2['Guard Position 1'];
  assert.equal(Math.abs(dx),expectedX);assert.equal(row.root[1],expectedY);
  seenSides.add(Math.sign(dx));
}
assert.deepEqual([...seenSides].sort(),[-1,1]);
for(const row of evidence.shots){
  const delta=row.root[0]-row.baseX,side=Math.sign(delta);
  const post=evidence.prefabSlots.Tower2['Guard Position 1'];
  assert.equal(Math.abs(delta),post[0]);assert.equal(row.root[1],post[1]);
  assert(Math.abs(row.origin[0]-(row.baseX+side*post[0]+row.facing*.15))<1e-5);
  assert(Math.abs(row.origin[1]-(post[1]+.4))<1e-5);
}
console.log('两侧四级箭塔的站位、人数、箭矢出口及读档通过。原版塔上实射 '+evidence.shots.length+' 支。');
