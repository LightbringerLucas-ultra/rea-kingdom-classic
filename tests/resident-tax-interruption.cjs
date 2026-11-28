const assert=require('node:assert/strict');
const Game=require('../game.js');
const original=require('./original-resident-tax-interruption.json');
const dt=1/original.rate;

function lane(role,amount){
  const game=new Game('resident-tax-interruption');
  game.skipTutorial();
  const s=game.state;
  s.people=[];s.enemies=[];s.coins=[];s.tools=[];s.animals=[];s.waves=[];s.sites=[game.camp];
  const p=game.person(role,game.center+600,1);
  p.held=amount;s.player.x=p.x;
  game.peopleTick(dt);
  assert(p.taxOffer);
  s.player.x=p.x-12*40;
  return {game,s,p};
}
function strike(game,p){
  const s=game.state;
  // The native fixture delivers the hit directly; remove earlier loose tax coins
  // so the test raider reaches the payer instead of fleeing with one of them.
  s.coins=[];
  s.enemies=[{id:game.id(),kind:'greed',x:p.x,y:0,hp:1,maxHp:1,dir:1,side:1,home:s.width-100,cooldown:0}];
  game.enemyTick(dt);
  s.enemies=[];
  s.tools=[];
  assert(p.stunned);
}
function advanceUntil(sim,predicate){
  for(let i=0;i<60;i++){
    if(predicate())return;
    sim.game.step(dt,{});
  }
  assert(predicate(),'等待原版事件触发超时');
}
// Both original balances were legal before the first tax coin was dispatched.
{
  const {game,p}=lane('citizen',original.retained.initial);
  for(let frame=1;frame<=6;frame++)game.step(dt,{});
  strike(game,p);
  assert.equal(p.role,'citizen');assert.equal(p.held,original.retained.onHit);
  assert(p.taxOffer);
  let after=Game.load(game.save());
  for(const g of [game,after]){
    const payer=g.state.people.find(w=>w.id===p.id);
    let collected=false;
    for(let i=0;i<23;i++){g.step(dt,{});if(g.state.coins.some(c=>c.taxPayer===p.id))collected=true;}
    assert(collected&&payer.stunned);
    assert.equal(payer.held,original.retained.final);assert(!payer.taxOffer);
  }
}
{
  const sim=lane('archer',original.archer.initial),{p,game}=sim;
  advanceUntil(sim,()=>p.held===original.archer.beforeHit);
  strike(game,p);
  assert.equal(p.role,'citizen');assert.equal(p.held,original.archer.onHit);assert(!p.taxOffer);
  for(const g of [game,Game.load(game.save())]){
    for(let i=0;i<25;i++)g.step(dt,{});
    const payer=g.state.people.find(a=>a.id===p.id);
    assert(payer.stunned);assert.equal(payer.held,original.archer.final);
  }
}
{
  const sim=lane('citizen',original.promoted.initial),{s,p,game}=sim;
  advanceUntil(sim,()=>p.held===original.promoted.onChange);
  s.tools.push({id:game.id(),kind:'bow',stock:1,x:p.x,side:1});
  advanceUntil(sim,()=>p.role==='archer');
  assert(!p.taxOffer);
  for(let i=0;i<22;i++)game.step(dt,{});
  assert.equal(p.held,original.promoted.final);
}
{
  const {s,p,game}=lane('citizen',original.contact.initial);
  p.taxOffer=null;strike(game,p);
  assert(!p.taxOffer);assert.equal(p.held,original.contact.onHit);
  for(let i=0;i<20;i++)game.step(dt,{});
  assert(!p.taxOffer&&p.stunned);
  for(let i=0;i<22;i++){
    s.player.x=p.x;game.step(dt,{});
  }
  assert(p.stunned&&p.held===original.contact.final);
  assert(s.coins.some(c=>c.taxPayer===p.id));
}
{
  const {game,p}=lane('citizen',3);
  p.held=8;p.stunned=true;p.invulnerable=1;
  const restored=Game.load(game.save()).state.people.find(a=>a.id===p.id);
  assert.equal(restored.held,3);assert(!restored.taxOffer);
}
console.log('通过受击后同钱包续缴、双向转职清除旧税、眩晕期间靠近后新缴税，以及新旧存档。');
