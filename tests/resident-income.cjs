const assert=require('node:assert/strict');
const Game=require('../game.js');
const ref=require('./original-resident-income.json');
const U=40;
function setup(){
  const game=new Game('resident-contact-income');
  game.skipTutorial();
  const s=game.state;
  s.people=[];s.coins=[];s.tools=[];s.sites=[game.camp];s.animals=[];s.enemies=[];
  s.player.x=game.center+20*U;
  return game;
}
for(const [role,before,after] of ref.contact){
  const g=setup(),p=g.person(role,g.center,1);
  p.held=before;
  const c=g.coin(p.x,0,0,true,.3*U,0);
  if(role==='archer')c.hunt=true;
  const distant=g.coin(p.x+2*U,0,0,true,.3*U,0);
  distant.hunt=true;
  if(role==='archer' && before===12){
    p.goal=p.x;g.marchPerson(p,.02);
    assert(!p.coinId,'满袋弓手不主动追逐野兔掉落的金币');
  }
  g.collectForPerson(p);g.collectResidentCoin(c);
  assert(c.taken);assert.equal(p.held,after);assert(!distant.taken);
}
{
  const g=setup(),p=g.person('vagrant',g.center,1);
  const gift=g.coin(p.x,0,5,true,.3*U,0);
  g.collectForPerson(p);
  assert(gift.taken);assert.equal(p.role,'citizen');assert.equal(p.held,ref.afterRecruit);
  g.equipCitizen(p,{kind:'bow',side:1,stock:1,x:p.x});
  assert.equal(p.role,'archer');assert.equal(p.held,ref.beforeFirstHunt);
  for(const item of Array.from({length:ref.refundBatch},()=>g.coin(p.x,0,0,false,0,0)))
    item.friendlyClaimedByRider=true;
  const loaded=Game.load(g.save());
  const archer=loaded.state.people.find(v=>v.id===p.id);
  loaded.collectForPerson(archer);
  assert.equal(archer.held,1+ref.refundBatch);
  assert.equal(loaded.state.coins.filter(v=>v.friendlyClaimedByRider&&v.taken).length,ref.refundBatch);
}
console.log('通过实机居民满袋接触、弓手满袋停止追币、招募币转职保留及五枚同帧退款。');
