'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),native=require('./original-tower-duty.json');
const Game=require(require.main===module&&process.argv[2]?path.resolve(process.argv[2],'game.js'):'../game.js');
const change=native.transitions.find(r=>r.event==='BecomeSafe');
assert(change && native.samples[0].safe===false);
const previous=native.samples[0].guards;
for(const sample of native.samples){
  assert.deepEqual(sample.guards,previous);
  assert.equal(sample.safe,sample.frame>=change.frame);
}
function check(GameType){
  const g=new GameType('paired-tower-keepers');g.skipTutorial();
  const s=g.state,site=(side)=>({id:g.id(),kind:'tower',level:2,hp:10,x:g.center+side*250,side});
  const towers=[site(-1),site(1)];s.people=[];s.sites=[g.camp,...towers];s.kingdomSafe=false;
  const create=t=>{
    let archer;
    do{archer=g.person('archer',t.x,t.side);if(archer.id%3===0)s.people.pop();}while(archer.id%3===0);
    return archer;
  };
  const keepers=towers.map(create),later=towers.map(create);
  g.plan();
  assert.deepEqual(keepers.map(p=>p.station),towers.map(t=>t.id));
  s.kingdomSafe=true;s.people=[...later,...keepers];
  for(let n=0;n<4;n++)g.plan();
  assert.deepEqual(keepers.map(p=>p.station),towers.map(t=>t.id));
  assert.deepEqual(later.map(p=>p.station),[null,null]);
  const saved=GameType.load(g.save());
  saved.plan();
  assert.deepEqual(saved.state.people.filter(p=>p.station).map(p=>p.id),keepers.map(p=>p.id));
  const broken=saved.state.sites.find(b=>b.id===towers[0].id);
  broken.level=0;saved.plan();
  assert.equal(saved.state.people.find(p=>p.id===keepers[0].id).station,null);
  assert.equal(saved.state.people.find(p=>p.id===keepers[1].id).station,towers[1].id);
}
check(Game);
console.log('原机守夜结束前后为同两名塔卫，学习版的既有守卫跨天、读档和单侧拆塔复测通过。');
