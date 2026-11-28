const assert=require('node:assert/strict');
const Game=require('../game.js'),ref=require('./original-tender-cancel.json');
const phases={holding:'Holding',paying:'Transaction',complete:'Completed',cancelling:'Cancelling'};
function fixture(coins){
  const g=new Game('native-bow-refund');g.skipTutorial();
  const s=g.state;s.people=[];s.coins=[];s.tax=0;g.camp.level=1;
  const shop=s.sites.find(q=>q.kind==='bow');
  s.sites=[g.camp,shop];s.animals=[];shop.stock=0;
  Object.assign(s.player,{x:shop.x,dir:-1,coins});
  return {g,s,shop};
}
for(const [key,state] of Object.entries(ref.cases)){
  const {g,s,shop}=fixture(state.initial),frames=state.frames;
  const pickup=[],expectedPickup=[];
  const archer=key==='intercept'?g.person('archer',shop.x+240):null;
  if(archer){archer.held=frames[0][5];s.people=[archer];}
  const phasesSeen=new Set();
  let saved,restored,previousWallet=state.initial,archerPickup;
  function input(game,i){
    const target=game.state.sites.find(q=>q.kind==='bow'),next=frames[i+1];
    game.state.player.x=target.x+(next[1]-ref.nativeShopWorldX)*40;
    if(archer && i>=22){
      const actor=game.state.people.find(p=>p.id===archer.id);actor.x=target.x+.36*40;
    }
    game.step(1/state.rate,{pay:!!frames[i][0]});
  }
  for(let i=0;i<frames.length;i++){
    const [,nativeX,phase,wallet,reserved,otherCoins]=frames[i];
    const tx=s.tender,actual=tx?phases[tx.phase]:'None';
    assert.equal(actual,phase,key+' phase '+i);assert.equal(tx?.reserved||0,reserved,key+' slots '+i);
    const release=ref.releaseChecks.find(r=>r[0]===key && r[1]===i);
    if(release){
      const coin=s.coins.find(c=>c.friendlyClaimedByRider);
      assert(coin && !coin.claim && !coin.droppedByPlayer);
      assert(Math.abs((coin.x-shop.x)/40+ref.nativeShopWorldX-release[2])<.00002);
      assert(Math.abs(coin.y/40+ref.nativeFeetWorldY-release[3])<.007);
    }
    if(tx?.phase==='cancelling' && !saved){
      saved=g.save();restored=Game.load(saved);assert.equal(restored.state.tender.phase,'cancelling');
    }
    phasesSeen.add(phase);
    if(i){
      if(wallet>frames[i-1][3])expectedPickup.push(i);
      if(s.player.coins>previousWallet)pickup.push(i);
    }
    if(!expectedPickup.length && !pickup.length)assert.equal(s.player.coins,wallet,key+' wallet '+i);
    if(archer && archer.held>frames[0][5])archerPickup??=i;
    previousWallet=s.player.coins;
    if(i<frames.length-1){input(g,i);if(restored)input(restored,i);}
  }
  if(restored)assert.deepEqual(restored.state,s);
  if(key==='intercept'){
    assert.equal(s.player.coins,frames.at(-1)[3]);assert.equal(archer.held,frames.at(-1)[5]);
    assert.equal(s.coins.length,0);
    assert(Math.abs(archerPickup-frames.findIndex(row=>row[5]>frames[0][5]))<=2);
  }
  if(key==='complete')assert.equal(shop.stock,1);
  if(key==='rapid')assert(phasesSeen.has('Cancelling') && !s.coins.length);
  assert.equal(pickup.length,expectedPickup.length,key+' pickup count');
  for(let i=0;i<pickup.length;i++)assert(Math.abs(pickup[i]-expectedPickup[i])<=2,key+' pickup frame '+pickup[i]+' vs '+expectedPickup[i]);
}
for(const [name,slot] of Object.entries(ref.slots)){
  const keys={'ShopBow(Clone)':'bow','ShopHammer(Clone)':'hammer','Statue Worker(Clone)':'builderStatue','Statue Archer(Clone)':'archerStatue','Mason Shrine Wood(Clone)':'stoneShrine','Castle1(Clone)':'camp'};
  const pos=globalThis.classicTenderSlot({}, {kind:keys[name],x:slot[0]*40,level:1},slot[2],0);
  assert(Math.abs(pos.x/40-slot[3])<.00002);assert(Math.abs(pos.y/40+ref.nativeFeetWorldY-slot[4])<.00002);
}
assert(ref.releaseChecks.every(r=>r[4]==='Anybody' && r[5] && r[6]));
// Migrate both the old waiting/paid transaction fields and saves written
// before the origin of a flying coin was recorded.
for(const paid of [false,true]){
  const {g,s}=fixture(4);
  for(let i=0;i<(paid?17:5);i++)g.step(1/60,{pay:true});
  const previous=JSON.parse(g.save()),tx=previous.tender;
  delete tx.phase;delete tx.flights;
  const old=Game.load(previous);
  old.step(1/60,{pay:false});g.step(1/60,{pay:false});
  if(paid)assert.equal(old.state.tender.phase,'cancelling');
  else assert.equal(old.state.tender,null);
  for(let i=0;i<70;i++){old.step(1/60,{});g.step(1/60,{});}
  assert.equal(old.state.player.coins,s.player.coins);
  assert.equal(old.state.coins.length,s.coins.length);
  assert.equal(old.state.tender,null);
}
{
  const {g,s,shop}=fixture(4);
  const knight=g.person('knight',shop.x+90);s.people=[knight];knight.held=0;
  const refund=g.coin(shop.x,0,0,false,0,0);refund.friendlyClaimedByRider=true;
  g.marchPerson(knight,.02);assert.notEqual(knight.coinId,refund.id);
  knight.x=refund.x;g.collectForPerson(knight);
  assert.equal(knight.held,1);assert(refund.taken);
}
console.log('通过原版弓摊短按、付款、撤销、撤销中连续再按、离开与弓手截取退款、逐帧悬币及撤销中读档。');
