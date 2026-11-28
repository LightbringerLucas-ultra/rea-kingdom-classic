const assert=require('node:assert/strict');
const Game=require('../game.js');
const checkPaymentReload=require('./repeat-payment-menu.cjs');
const sample=require('./original-shield-menu.json');
const dt=1/sample.hz,U=40;
let maxX=0,maxY=0;
function setup(ref){
  const game=new Game('native-western-shield');
  game.skipTutorial();
  const s=game.state,shield=s.sites.filter(b=>b.kind==='shield').sort((a,b)=>a.x-b.x)[0];
  s.people=[];s.animals=[];s.coins=[];game.camp.level=6;
  s.player.x=shield.x+(ref.playerX-ref.shieldX)*U;s.player.dir=-1;s.player.coins=13;
  return {game,s,shield};
}
const tick=(g,pay=false)=>g.step(dt,{pay});
function stopAt(g,test){
  for(let i=0;!test();i++){assert(i<110);tick(g,true);}
}
for(const [mode,ref] of Object.entries(sample.cases)){
  const {game:g,s,shield}=setup(ref);
  if(mode==='partial'||mode==='cancel'){
    stopAt(g,()=>s.tender?.reserved===2);
    if(mode==='cancel')tick(g);
    tick(g,mode==='partial');
  }else{
    stopAt(g,()=>shield.stock===1);
    for(let i=0;i<ref.menuFrame-ref.purchaseFrame;i++)tick(g);
  }
  const exact=g.save(),menu=g.saveForMenu();
  assert.equal(g.save(),exact,'preparing the menu slot cannot change the running game');
  for(const raw of [exact,menu]){
    const restored=Game.loadMenuSave(raw),z=restored.state;
    assert.equal(z.tender,null);
    assert.equal(z.priceFade,undefined);
    assert.equal(z.sites.find(b=>b.id===shield.id).stock,ref.shieldStatus);
    assert.equal(z.player.coins,ref.walletOnRead);
    assert.equal(z.coins.length,ref.coins.length,mode);
    assert.equal(new Set(z.coins.map(c=>c.poolSlot)).size,z.coins.length);
    assert(z.coins.every(c=>!z.coinPool.free.includes(c.poolSlot)));
    const coins=[...z.coins].sort((a,b)=>a.x-b.x);
    for(let i=0;i<coins.length;i++){
      const [,x,y]=ref.coins[i],coin=coins[i];
      const dx=Math.abs((coin.x-shield.x)/U+ref.shieldX-x),dy=Math.abs(coin.y/U+sample.feetY-y);
      maxX=Math.max(maxX,dx);maxY=Math.max(maxY,dy);
      assert(dx<.002 && dy<.002, mode+' '+i+' position '+dx+'/'+dy);
    }
    const again=Game.loadMenuSave(restored.saveForMenu());
    checkPaymentReload(restored,again);
    for(let i=0;i<90;i++)tick(restored);
    assert.equal(z.player.coins,ref.walletAfterContact,mode+' contacts');
    assert.equal(z.coins.length,ref.coins.length-ref.receipts.length);
    checkPaymentReload(restored,Game.loadMenuSave(restored.saveForMenu()));
  }
}
{
  const {game:g,shield}=setup(sample.cases.full);
  stopAt(g,()=>shield.stock===1);
  const menuCounts=new Map(sample.fade.menuByFrame.map(([frame,count])=>[frame,count]));
  for(const [age,n] of sample.fade.activeByFrame){
    if(age)tick(g);
    const exact=g.save(),copy=Game.load(exact);
    assert.deepEqual(copy.state.priceFade,g.state.priceFade,'exact price state at '+age);
    assert.deepEqual(copy.state.coinPool,g.state.coinPool,'exact pool state at '+age);
    assert.equal(g.state.priceFade?.reserved||0,n,'active native price coins at '+age);
    if(menuCounts.has(age)){
      assert.equal(Game.loadMenuSave(exact).state.coins.length,menuCounts.get(age),'menu slot at '+age);
      assert.equal(JSON.parse(g.saveForMenu()).coins.length,menuCounts.get(age));
    }
  }
}
{
  const {game:g}=setup(sample.cases.partial);
  assert.equal(g.saveForMenu(),g.save());
  stopAt(g,()=>g.state.tender?.reserved===2);
  const legacy=JSON.parse(g.save());
  delete legacy.tender.flights;delete legacy.tender.phase;
  const migrated=Game.loadMenuSave(legacy);
  assert.equal(migrated.state.player.coins,11);
  assert.equal(migrated.state.coins.length,2);
  assert.equal(Game.loadMenuSave(migrated.saveForMenu()).state.coins.length,2);
}
console.log('通过西盾四种原机菜单保存时点、落币接触、已购后价格币逐帧回收、旧菜单档及重复存读。',{maxX,maxY});
