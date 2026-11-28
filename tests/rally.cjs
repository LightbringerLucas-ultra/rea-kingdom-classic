const assert=require('node:assert/strict');
const Game=require('../game.js');
const g=new Game('rally-check'),s=g.state;g.skipTutorial();
s.people=[];g.camp.level=6;
const flag=s.sites.find(b=>b.kind==='standard' && b.side===1);
g.plan();assert(flag.hidden);
const outpost=s.sites.find(b=>b.kind==='wall' && b.side===1 && b.x>g.center+15*40);
outpost.level=2;outpost.hp=outpost.maxHp=50;
g.wallsChanged();
g.plan();assert(flag.hidden);
for(let frame=0;frame<160;frame++)g.step(1/30);
assert(!flag.hidden);assert.equal(flag.x,outpost.x+30);
const one=g.person('knight',outpost.x,1),two=g.person('knight',outpost.x-7,1);
g.plan();assert.equal(g.rallyLeaders(flag).length,0);
for(let i=0;i<9;i++)g.person('archer',outpost.x-43-i,1);
g.person('archer',g.center-1600,-1);
s.elapsed+=11;g.plan();
for(const leader of [one,two]){
  assert.equal(s.people.filter(p=>p.knightId===leader.id).length,4);
}
assert.equal(g.rallyLeaders(flag).length,2);
assert.equal(g.offer(flag).cost,4);
s.player.x=flag.x;s.player.coins=4;
for(let i=0;i<60;i++)g.step(1/30,{pay:true});
assert.equal(s.player.coins,0);
assert.equal(s.parties.length,2);
assert.equal(s.people.filter(p=>p.role==='archer' && p.party!=null).length,8);
assert.equal(s.people.filter(p=>p.role==='archer' && !p.knightId).length,2);
console.log('通过：外墙升旗、近处弓手编队、一笔四币调动两队骑士、留守弓手。');
