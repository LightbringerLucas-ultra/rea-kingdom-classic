const assert=require('node:assert/strict');
const Game=require('../game.js');
const native=require('./original-peasant-tools.json');
const {keys}=require('./first-night/固定种子首夜原机.json');
const dt=1/native.hz,U=40;
const observations=native.competition.observations;
const both=observations[1446].filter(a=>a.role==='Peasant');
assert.equal(both.length,2);assert(both.every(a=>a.speed===1.4 && a.state==='GrabTool'));
assert.equal(both[0].target,both[1].target);
assert(observations[1428].every(a=>a.state==='Idle' && a.speed===.6));
assert.equal(observations[1462].filter(a=>a.role==='Archer').length,1);
assert.deepEqual(native.registrations.before,[1330,[]]);
assert.deepEqual(native.registrations.after,[1332,[['ShopBow(Clone)','0.5'],['ShopHammer(Clone)','-8.5']]]);

// Replay the two actual resident poses at rack delivery. The native observer
// samples every two frames, so each scanner transition has a one-frame bracket.
{
  const replay=new Game('observed-resident-poses');replay.skipTutorial();
  const state=replay.state;state.people=[];state.coins=[];state.enemies=[];state.animals=[];
  const shop=state.sites.find(b=>b.kind==='bow');
  const toWorld=x=>shop.x+(x-.5)*U;
  replay.pay({entity:shop,cost:1},true);
  const people=observations[1428].map(a=>{
    const p=replay.person('citizen',toWorld(a.x));
    const scan=Object.entries(observations).find(([,row])=>row.some(c=>c.id===a.id && c.state==='GrabTool'))[0];
    p.goal=toWorld(a.goal);p.vx=Math.sign(p.goal-p.x)*(.6-.12)/1.02*U;
    p.peasantOrder={scanAt:(scan-1428)*dt,globalAt:20,idle:true};
    return p;
  });
  let equip;
  for(let frame=1429;frame<=1465;frame++){
    replay.step(dt);
    if(frame===1446)assert(people.every(p=>p.task===shop.id));
    if(people[0].role==='archer'){
      equip=frame;break;
    }
  }
  assert.equal(people[1].role,'citizen');
  assert(Math.abs(equip-1462)<=2,'双人争弓的接触帧 '+equip);
  const observed=observations[1462].find(p=>p.role==='Archer');
  assert(Math.abs(people[0].x-toWorld(observed.x))<.06*U);
}

// The initial conditions here are a normal new game, with no repositioned
// objects. The three native reference runs received the same 338 input edges.
const g=new Game(native.mapSeed),s=g.state,bow=s.sites.find(b=>b.kind==='bow');
const inputs=new Map(keys.map(([f,move,pay])=>[f,{move,pay:!!pay}]));
assert.equal(inputs.size,338);
while(s.intro.stage!=='ride')g.step(dt,{move:1});
let input={},first,shopPaid,recruits=[],firstOrders=new Map(),previousWallet=0,clocks=[];
let shopsBefore,shopsAfter;
const nativeX=x=>(x-g.center)/U-4;
for(let f=1;f<=1570;f++){
  input=inputs.get(f-1)??input;
  const wasStock=bow.stock;
  g.step(dt,input);
  if(!wasStock && bow.stock)shopPaid=f;
  if(previousWallet!==s.player.coins){
    clocks.push([f,s.player.coins]);previousWallet=s.player.coins;
  }
  const p=s.people.filter(n=>n.settler);
  for(const v of p){
    if(v.role==='citizen' && !recruits.some(row=>row[1]===v.id))recruits.push([f,v.id]);
    if(v.task===bow.id && !firstOrders.has(v.id))firstOrders.set(v.id,f);
  }
  const a=p.find(v=>v.role==='archer');
  if(a && !first)first=[f,nativeX(a.x)];
  if(f===native.registrations.before[0])shopsBefore=g.openShops().map(b=>b.kind).sort();
  if(f===native.registrations.after[0])shopsAfter=g.openShops().map(b=>b.kind).sort();
}
assert.deepEqual(shopsBefore,[]);assert.deepEqual(shopsAfter,['bow','hammer']);
assert.equal(shopPaid,native.observedGames.find(q=>q.run===native.competition.source).shopPaid);
assert.equal(firstOrders.size,2);
assert([...firstOrders.values()].every(f=>f>=shopPaid && f<first[0]));
const reference=native.nativeInputComparison;
assert(reference.some(r=>JSON.stringify(r.opening)===JSON.stringify(clocks.slice(0,10).map(t=>t[0]))));
for(const r of reference)assert.deepEqual(clocks.filter(t=>t[0]>1106 && t[0]<=1418),r.paymentAndRefund);
for(let i=0;i<2;i++){
  const values=reference.map(r=>r.recruits[i]);
  assert(recruits[i][0]>=Math.min(...values) && recruits[i][0]<=Math.max(...values));
}
const frames=reference.map(r=>r.firstArcherWallet[0]);
const position=reference.map(r=>r.firstArcherWallet[1]);
assert(first[0]>=Math.min(...frames) && first[0]<=Math.max(...frames));
assert(first[1]>=Math.min(...position)-.01 && first[1]<=Math.max(...position)+.01);
console.log('普通新局首名弓手',first,'原机三局首名弓手余额记录帧',frames);
