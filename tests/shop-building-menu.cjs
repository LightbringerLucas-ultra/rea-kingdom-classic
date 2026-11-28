const assert=require('node:assert/strict');
const Game=require('../game.js');
const checkPaymentReload=require('./repeat-payment-menu.cjs');
const ref=require('./original-shop-building-menu.json');
const U=40,dt=1/ref.hz;
for(const [name,r] of Object.entries(ref.cases)){
  const g=new Game('native-price-menu'),s=g.state,wall=name.startsWith('wall');
  g.skipTutorial();g.camp.level=6;
  const b=s.sites.find(q=>q.kind===(wall?'wall':'bow'));
  s.sites=[g.camp,b];s.people=[];s.animals=[];s.coins=[];
  if(wall){b.wreckLevel=3;b.level=0;b.hp=0;}
  Object.assign(s.player,{x:b.x+(r.playerX-r.targetX)*U,z:r.playerZ,dir:1,coins:r.paymentWallet});
  for(let i=0;!s.tender?.reserved;i++){assert(i<20);g.step(dt,{pay:true});}
  const slot=globalThis.classicTenderSlot(s,b,r.price,0);
  assert(Math.abs(slot.z-r.slotZ)<(wall?.01:1e-6));
  const flight=s.tender.flights[0];
  const duration=Math.hypot(flight.endX-flight.x,flight.endY-flight.y,flight.depthDelta)/(5*U);
  assert(Math.abs(duration-r.firstFlightDuration)<(wall?.002:1e-6));
  if(r.purchaseFrame){
    for(let i=0;!(wall?b.build:b.stock);i++){assert(i<45);g.step(dt,{pay:true});}
    for(let i=0;i<r.menuFrame-r.purchaseFrame;i++)g.step(dt,{});
  }else{
    for(let i=0;i<r.menuFrame-r.firstDebitFrame;i++)g.step(dt,{pay:true});
  }
  const source=g.save(),menu=g.saveForMenu();
  assert.equal(g.save(),source);
  for(const raw of [source,menu]){
    const restored=Game.loadMenuSave(raw),z=restored.state,target=z.sites.find(q=>q.id===b.id);
    assert(!z.tender&&!z.priceFade);
    assert.equal(z.player.coins,r.walletOnRead);
    assert.equal(z.coins.length,r.coins.length);
    assert.equal(new Set(z.coins.map(c=>c.poolSlot)).size,z.coins.length);
    assert(z.coins.every(c=>!z.coinPool.free.includes(c.poolSlot)));
    for(const [i,c] of [...z.coins].sort((a,b)=>a.x-b.x).entries()){
      assert(Math.abs((c.x-b.x)/U+r.targetX-r.coins[i][1])<.002);
      assert(Math.abs(c.y/U+ref.feetY-r.coins[i][2])<.002);
    }
    if(wall){
      assert.equal(r.targetData.find(k=>k.type==='WorkableBuilding').fields.currentBuildPoints,0);
      assert(target.build>0);
    }else{
      assert.equal(target.stock,r.targetData.find(k=>k.type==='PayableShop').fields.items.count);
    }
    checkPaymentReload(restored,Game.loadMenuSave(restored.saveForMenu()));
    for(let i=0;i<120;i++)restored.step(dt,{});
    assert.equal(z.player.coins,r.walletAfterContact,name+' physical receipts');
    assert.equal(z.coins.length,r.coins.length-r.receipts.length);
    checkPaymentReload(restored,Game.loadMenuSave(restored.saveForMenu()));
  }
}
console.log('通过弓摊买成、弓摊只付一枚、破墙开工后菜单存读的原机位置、物品、工程和实际接触拾币。');
