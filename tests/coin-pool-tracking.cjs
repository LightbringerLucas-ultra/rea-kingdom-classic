const assert=require('node:assert/strict');
const Game=require('../game.js');
const native=require('./original-coin-pool-tracking.json');
const U=40,dt=1/native.rate;
function fixture(paused) {
  const g=new Game('coin-slot-pursuit'),s=g.state;
  g.skipTutorial();g.camp.level=1;
  const shop=s.sites.find(b=>b.kind==='bow');
  s.sites=[g.camp,shop];s.people=[];s.coins=[];s.enemies=[];s.animals=[];
  s.coinPickups=[];s.coinPool={next:0,free:[]};s.phase='day';s.kingdomSafe=true;
  s.player.x=shop.x;s.player.coins=5;
  const a=g.person('archer',shop.x+14*U,1);
  const c=g.coin(a.x+2*U,0,0,false,.15*U,0);c.hunt=true;
  a.coinScan.last=s.elapsed-1;
  a.fieldOrder={guarding:false,arrived:true,restUntil:s.elapsed};
  g.marchPerson(a,.02);
  const slot=c.poolSlot,id=c.id;
  assert.equal(a.coinFollow,slot);
  if(paused)a.aim={target:-1,remaining:2.5};
  c.x=a.x;c.y=.18*U;
  g.collectForPerson(a);assert(c.taken);
  while(s.coinPickups.length){
    if(a.coinFollow!=null)g.marchPerson(a,dt);
    g.coinTick(dt);
  }
  // An unpaused Mover observes the inactive instance before the next purchase.
  for(let n=0;n<3;n++)if(a.coinFollow!=null)g.marchPerson(a,dt);
  assert.equal(a.coinFollow!=null,native.cases[String(paused)].followingWhileInactive);
  return {g,slot,id,archer:a.id};
}
function step(g,archer,frame) {
  const s=g.state,a=s.people.find(p=>p.id===archer),shop=s.sites.find(b=>b.kind==='bow');
  s.elapsed+=dt;
  if(frame===21)s.player.x=shop.x+3*U;
  if(frame===155)s.player.x=shop.x-4*U;
  if(frame===150)a.aim=null;
  g.updateTender(dt,{pay:frame>=3 && frame<14});
  if(a.coinFollow!=null)g.marchPerson(a,dt);
  g.collectForPerson(a);g.coinTick(dt);
}
for(const paused of [true,false]){
  const {g,slot,id,archer}=fixture(paused),ref=native.cases[String(paused)];
  const branches=[g,Game.load(g.save())];
  let fake=false,refund=false;
  for(let frame=0;frame<800;frame++){
    for(const game of branches)step(game,archer,frame);
    const flight=g.state.tender?.flights?.find(f=>f?.poolSlot===slot);
    const released=g.state.coins.find(c=>c.poolSlot===slot && c.friendlyClaimedByRider);
    if(flight && !fake){
      assert(g.coinSlotX(slot)!=null);
      branches.push(Game.load(g.save()));fake=true;
    }
    if(released && !refund){
      assert.notEqual(released.id,id,'同一活动对象对应两枚不同的逻辑金币');
      branches.push(Game.load(g.save()));refund=true;
    }
  }
  assert(fake&&refund);
  for(const game of branches){
    const a=game.state.people.find(p=>p.id===archer);
    assert.equal(a.held,ref.finalBalance);
    const relative=(a.x-game.state.sites.find(b=>b.kind==='bow').x)/U;
    assert(paused?relative<1:relative>12);
  }
}
{
  const {g,slot}=fixture(true),a=g.state.people[0];
  a.aim=null;a.fieldStep=0;
  g.marchPerson(a,.009);assert.equal(a.coinFollow,slot);
  g.marchPerson(a,.011);assert.equal(a.coinFollow,undefined);
}
// Old saves have logical coin IDs with no physical pool. Attach a new slot
// lazily and never recycle an ID belonging to a distinct coin or to a purchase.
{
  const {g}=fixture(false),a=g.state.people[0];
  const coin=g.coin(a.x+U,0,0,false,0,0);coin.hunt=true;
  const save=JSON.parse(g.save());delete save.coinPool;
  for(const person of save.people)delete person.coinScan;
  for(const item of save.coins)delete item.poolSlot;
  for(const f of save.coinPickups||[])delete f.poolSlot;
  const copy=Game.load(save),who=copy.state.people[0];
  for(let tick=0;tick<=10*native.rate && !who.coinFollow;tick++){
    copy.state.elapsed+=dt;copy.marchPerson(who,dt);
  }
  assert(who.coinFollow>0);
  assert(copy.state.coins.some(c=>c.id===coin.id && c.poolSlot===who.coinFollow));
}
console.log('通过兔币回收复用为付款悬币及退款、追踪中断与继续、三个存档位置和旧档。');
