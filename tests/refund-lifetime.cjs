const assert=require('node:assert/strict');
const Game=require('../game.js');
const reference=require('./original-refund-lifetime.json');
const g=new Game('uncollected-refund'),s=g.state;
g.skipTutorial();s.sites=s.sites.filter(b=>b===g.camp || b.kind==='bow');g.camp.level=1;
const shop=s.sites.find(b=>b.kind==='bow');
s.people=[];s.animals=[];s.coins=[];s.player.x=shop.x;s.player.coins=3;
for(let n=0;n<45;n++){
  g.step(1/60,{pay:n>=3 && n<14});
  if(s.coins.some(c=>c.friendlyClaimedByRider))break;
}
const refund=s.coins.find(c=>c.friendlyClaimedByRider);
assert(refund);assert.equal(s.player.coins,2);
s.player.x=g.center-30*40;
const ordinary=g.coin(refund.x+100,0,0,false,0,0);
let frame=0;
for(;frame<reference.saveAt*30;frame++)g.coinTick(1/30);
const restored=Game.load(g.save());
for(;frame<reference.lastWatched*30;frame++){
  g.coinTick(1/30);restored.coinTick(1/30);
}
for(const game of [g,restored]){
  const data=game.state;
  assert(!data.coins.some(c=>c.id===ordinary.id),'普通散币按期回收');
  const remaining=data.coins.find(c=>c.id===refund.id);
  assert(remaining && !remaining.taken,'取消交易的实物退款仍在原处');
  const before=data.player.coins;
  data.player.x=remaining.x;
  game.coinTick(1/30);
  assert.equal(data.player.coins-before,reference.recovered);
  assert(!data.coins.includes(remaining));
}
console.log('通过原机取消的铺面付款长时保留、普通散币定时回收、重新拾取与中途读档。');
