const assert=require('node:assert/strict');
const Game=require('../game.js');
const U=40,dt=1/30;
function setup(){
  const game=new Game('tool-rack-competition');game.skipTutorial();
  const s=game.state;
  s.people=[];s.animals=[];s.coins=[];s.tools=[];s.enemies=[];s.waves=[];
  s.time=.25;s.phase='day';s.kingdomSafe=true;
  return game;
}
function citizen(game,x,local=true){
  const q=game.person('citizen',x);
  q.peasantOrder={scanAt:local?0:600,globalAt:600};
  return q;
}
function rack(game,kind,units,count){
  const shop=game.site(kind,game.center+units*U,1);
  for(let i=0;i<count;i++)game.pay({entity:shop,kind:'tool',cost:1},true);
  return shop;
}
function get(g,id){return g.state.people.find(p=>p.id===id);}
function finish(g,stop,limit=350){
  for(let f=1;f<=limit;f++){g.step(dt);if(stop())return f;}
  assert.fail('未在预期时间内抵达工具');
}
// Both scanners hold the same physical bow. The later resident takes it first.
{
  const g=setup(),bow=rack(g,'bow',42,1);
  const far=citizen(g,bow.x-6*U),near=citizen(g,bow.x-2*U);
  g.step(dt);
  for(const p of [far,near]){
    assert.equal(p.task,bow.id);assert.equal(p.peasantOrder.serial,bow.toolSlots[0].serial);
    assert.equal(p.goal,bow.x+.4*U);
  }
  assert.equal(bow.toolSlots[0].claimBy,undefined);
  const resumed=Game.load(g.save());
  const done=run=>finish(run,()=>get(run,near.id).role==='archer');
  assert.equal(done(g),done(resumed));
  for(const run of [g,resumed]){
    assert.equal(get(run,far.id).role,'citizen');
    run.step(dt);assert.equal(get(run,far.id).task,null);
    assert.equal(run.state.sites.find(b=>b.id===bow.id).stock,0);
  }
}
// A daytime global claim may point far away. Local scanners and real contact
// still work when a different resident is pursuing that tool.
{
  const g=setup(),s=g.state,hammer=rack(g,'hammer',40,1),bow=rack(g,'bow',60,1);
  const a=citizen(g,g.center,false),b=citizen(g,g.center+U,false),c=citizen(g,bow.x-2*U);
  a.peasantOrder.globalAt=b.peasantOrder.globalAt=-1;
  s.kingdomSafe=false; // Daytime can begin with enemies still present.
  g.step(dt);
  assert.equal(a.task,bow.id);assert.equal(b.task,hammer.id);assert.equal(c.task,bow.id);
  assert.equal(bow.toolSlots[0].claimBy,a.id);assert.equal(hammer.toolSlots[0].claimBy,b.id);
  assert(Math.abs(bow.toolSlots[0].claimUntil-s.elapsed-60)<1e-6);
  // The global bow claimant physically walks into a hammer; its bow is claimable again.
  a.x=hammer.x-.98*U;g.step(dt);
  assert.equal(a.role,'builder');assert.equal(hammer.stock,0);
  const d=citizen(g,g.center,false);d.peasantOrder.globalAt=-1;
  g.step(dt);assert.equal(bow.toolSlots[0].claimBy,d.id);
  finish(g,()=>c.role==='archer');assert.equal(bow.stock,0);
}
// The already cached second candidate becomes selectable before the next scan.
// Replacing a physical item in the same hanger gives it a new identity.
{
  const g=setup(),bow=rack(g,'bow',40,3),watcher=citizen(g,bow.x-6*U);
  g.step(dt);
  const ids=bow.toolSlots.map(i=>i.serial),now=watcher.peasantOrder.scanAt;
  assert.deepEqual(watcher.peasantOrder.nearby,ids);
  const intercept=citizen(g,bow.x+.23*U,false);g.step(dt);
  assert.equal(intercept.role,'archer');assert.deepEqual(bow.toolSlots.map(i=>i?.serial??null),[null,ids[1],ids[2]]);
  g.pay({entity:bow,kind:'tool',cost:1},true);
  assert.equal(bow.stock,3);assert(bow.toolSlots[0].serial>ids[2]);
  const resumed=Game.load(g.save());
  for(const run of [g,resumed]){
    run.step(dt);const p=get(run,watcher.id);
    assert.equal(p.peasantOrder.serial,ids[1]);assert.equal(p.peasantOrder.scanAt,now);
    assert.equal(p.goal,bow.x+.6*U);
  }
}
// Separate sites have independent stock and jobs. Numeric-only rack data and
// the previous rack-level task format also load without losing any items.
{
  const g=setup(),samples=[['bow','archer',.43],['hammer','builder',-.98],
    ['scythe','farmer',-1.16275],['shield','knight',0]];
  const rows=samples.map(([kind,role,delta],i)=>{
    const shop=rack(g,kind,32*(i+1),1),p=citizen(g,shop.x+delta*U);
    return {shop,p,role};
  });
  const legacy=JSON.parse(g.save());delete legacy.toolSerial;
  for(const site of legacy.sites)delete site.toolSlots;
  for(const p of legacy.people)delete p.peasantOrder;
  legacy.people[0].task=rows[0].shop.id;
  for(const run of [g,Game.load(legacy)]){
    run.step(dt);
    for(const {shop,p,role} of rows){
      assert.equal(get(run,p.id).role,role);
      assert.equal(run.state.sites.find(b=>b.id===shop.id).stock,0);
    }
  }
}
// A far-away tool remains undiscovered on a scheduled night-time global scan.
{
  const g=setup(),s=g.state,bow=rack(g,'bow',42,1),p=citizen(g,g.center);
  s.time=.8;s.phase='night';p.peasantOrder.globalAt=-1;
  g.step(dt);assert.equal(p.task,null);assert.equal(bow.toolSlots[0].claimBy,undefined);
  assert(p.peasantOrder.globalAt>=20);
}
console.log('通过两人追一把弓、昼夜搜寻、跨工种接触、货架空位、旧存档与竞争中途续档。');
