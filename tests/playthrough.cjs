// The driver reads the map to plan, then acts exclusively through the public movement and payment inputs.
const Game=require('../game.js');
const assert=require('node:assert/strict');
const seed=process.argv[2] || 'amber';
const maxDays=Number(process.argv[3] || 65);
const expected=process.argv[4];
// The optional convoy controller buys both shields on one side, provisions the
// two captains and feeds coins to pursuers when they reach the monarch's side of a wall.
const convoy=process.argv[5]==='convoy';
if(expected && expected!=='either')assert(['won','lost'].includes(expected),'结局参数可以写 won、lost 或 either。');
const game = new Game(seed);
const s = game.state, player = s.player, center = game.center;
const sides = [-1, 1], actionCounts = {}, blocked = new Map();
const log = (...args) => console.log(seed, 'day', s.day, Math.round(s.elapsed), 'gold', player.coins, ...args);
function step(seconds, keys = {}) {
  let remaining=seconds;
  while(remaining>1e-7 && s.status==='playing'){
    const frame=Math.min(remaining,keys.move || keys.pay || s.tender ? 1/30 : .2);
    game.step(frame,keys);
    remaining-=frame;
  }
}
const sites = kind => s.sites.filter(b => b.kind === kind);
const population = (role, side) => s.people.filter(p => p.role === role && !p.captured && (!side || p.side === side));
const closest = (items, x) => items.reduce((a, b) => !a || Math.abs(b.x-x) < Math.abs(a.x-x) ? b : a, null);
const near = (kind, side = 0) => closest(sites(kind).filter(b => !side || b.side === side), center);
const safe = x => !s.enemies.some(e => e.hp > 0 && !e.flee && !e.loot && Math.abs(e.x-x) < 260);
const inside = x => x >= game.front(-1) && x <= game.front(1);
function accessible(x) {
  const low=Math.min(player.x,x)-150,high=Math.max(player.x,x)+150;
  return !s.enemies.some(e=>e.hp>0 && !e.flee && !e.loot && e.x>=low && e.x<=high) &&
    !sites('portal').some(b=>b.level && b.open && b.x>=low && b.x<=high);
}
function rideTo(target) {
  let timeout = Math.abs(target.x-player.x)/55+8;
  while (timeout > 0 && s.status === 'playing') {
    const dx = target.x-player.x;
    const velocity=player.rideMotion?.velocity||0;
    if (Math.abs(dx)<2.8 && !velocity) break;
    let brake=0,speed=Math.abs(velocity);
    while(speed>.18973666){speed-=.18973666;brake+=speed*.02*40;}
    const aim=dx-Math.sign(velocity)*brake;
    const h=Math.abs(aim)>50?.15:1/30;
    step(h,{move:Math.abs(aim)>1.8?Math.sign(aim):0,run:Math.abs(aim)>48});
    timeout -= h;
  }
  step(.1);
}
// Hold through the actual coin slots and the final confirmation animation.
function pay(target, kind) {
  if (!target || (blocked.get(target.id)||0)>s.elapsed) return false;
  rideTo(target);
  let prompt = game.interaction();
  if (prompt?.entity !== target || prompt.kind !== kind || prompt.disabled) {
    for (const dx of [-5,5,-12,12]) {
      rideTo({x:target.x+dx});
      prompt = game.interaction();
      if (prompt?.entity===target && prompt.kind===kind && !prompt.disabled) break;
    }
  }
  if (prompt?.entity !== target || prompt.kind !== kind || prompt.disabled || prompt.cost>player.coins) {
    blocked.set(target.id,s.elapsed+9); return false;
  }
  step(1/30,{pay:true});
  for(let frame=0;s.tender && !s.tender.complete && frame<30+prompt.cost*14;frame++)step(1/30,{pay:true});
  if(prompt.cost && !s.tender?.complete){step(.4);blocked.set(target.id,s.elapsed+3);return false;}
  step(.37);
  actionCounts[kind]=(actionCounts[kind]||0)+1;
  if (process.env.VERBOSE) log('input',kind,target.id,'at',Math.round(target.x-center));
  return true;
}
function purchase(b) {
  if (!b) return false;
  const offer=game.offer(b);
  if (!offer || offer.disabled || !offer.cost || offer.cost>player.coins) return false;
  return pay(b,offer.kind||b.kind);
}
function upgrade(kind,level,side=0) {
  const b=near(kind,side);
  return b && !b.build && b.level<level && purchase(b);
}
function secureFarm(side) {
  const farm=near('farm',side);
  if(!farm)return false;
  const b=closest(sites('wall').filter(w=>w.side===side&&(w.x-farm.x)*side>30 &&
    Math.abs(w.x-center)>=16*40),farm.x);
  for(const target of [farm,b].filter(Boolean)) {
    if(game.groundAt(target.x)!=='forest')continue;
    const grove=s.groves.find(r=>target.x>=r.left-72 && target.x<=r.right+72);
    if(!grove)continue;
    const trees=sites('forest').filter(t=>t.level && t.grove===grove.key && !t.build &&
      Math.abs(t.x-center)<Math.abs(target.x-center)+350 && game.offer(t)?.cost);
    const tree=closest(trees,center);
    if(tree && purchase(tree))return true;
  }
  if(!b || b.build || b.level>=4)return false;
  if(game.groundAt(b.x)!=='forest')return purchase(b);
  const tree=closest(sites('forest').filter(t=>t.level&&t.side===side&&
    Math.abs(t.x-center)<=Math.abs(b.x-center)+75 && !t.build && game.offer(t)?.cost),center);
  return purchase(tree);
}
// Add a staffed tower at each of the first two lines. Ground marks in a grove
// appear only once the trees adjoining the mark have actually been removed.
function fortifyTowers(side) {
  const line=sites('tower').filter(t=>t.side===side).sort((a,b)=>Math.abs(a.x-center)-Math.abs(b.x-center)).slice(0,2);
  for(const level of [1,2,3,4]) {
    for(const tower of line) {
      if(!tower.build && tower.level<level && purchase(tower))return true;
    }
  }
  return false;
}
function giveCoin(person){
  if(!person || !player.coins)return false;
  const beforeRole=person.role,beforeCoins=person.held;
  rideTo({x:person.x+(person.x>=player.x?-9:9)});
  step(.067,{pay:true});step(.10);
  for(let i=0;i<15 && person.role===beforeRole && person.held===beforeCoins;i++)step(.20);
  const accepted=person.role!==beforeRole || person.held>beforeCoins;
  if(accepted){
    const action=beforeRole==='vagrant'?'recruit':'provision';
    actionCounts[action]=(actionCounts[action]||0)+1;
  }
  return accepted;
}
function visitTreasury(){
  if(!s.tax)return false;
  rideTo({x:center+60});step(.8);
  return !s.tax;
}
function recruit() {
  const outside = s.phase==='day'||s.phase==='dawn';
  const available = population('vagrant').filter(p => {
    const gate=closest(sites('portal').filter(b=>b.level && b.side===Math.sign(p.x-center)),center);
    return (blocked.get(p.id)||0)<=s.elapsed && safe(p.x) &&
      (outside || inside(p.x)) && Math.abs(p.x-center)<Math.min(5200,gate?Math.abs(gate.x-center)-380:Infinity);
  });
  const p=closest(available,player.x);
  if (!p || player.coins<1 || !giveCoin(p)) return false;
  for(const q of available.filter(q=>q!==p && Math.abs(q.x-p.x)<95 && player.coins>1)) giveCoin(q);
  return true;
}
function hire(role, kind, goal, side=0) {
  const b=near(kind,side);
  if (!b || population(role,side).length+b.stock>=goal) return false;
  const offer = game.offer(b);
  if (!offer || offer.disabled || offer.cost>player.coins) return false;
  const available=population('citizen').length;
  const stocked=s.sites.reduce((a,v)=>a+(v.stock||0),0);
  if (available<=stocked && !recruit()) return false;
  return purchase(b);
}
function gather() {
  if (player.coins>=36) return false;
  const outside = s.phase==='day'||s.phase==='dawn';
  const choices=[];
  if(s.tax) choices.push({x:center+60,w:s.tax,tax:true});
  for(const b of sites('chest')) if(b.level && outside && Math.abs(b.x-center)<Math.abs(near('portal',b.side).x-center)-350)
    choices.push({x:b.x,w:8,chest:true});
  for(const p of s.people) if(!p.captured && ['archer','farmer','builder','citizen'].includes(p.role) && p.held>1)
    choices.push({x:p.x,w:p.held-1,resident:p});
  for(const coin of s.coins) if(!coin.taken && !coin.waterBound && !coin.droppedByPlayer && coin.lock<.5 && Math.abs(coin.x-center)<3900)
    choices.push({x:coin.x,w:1});
  const target=choices.filter(t=>(outside || inside(t.x)) && safe(t.x))
    .sort((a,b)=>b.w/(280+Math.abs(b.x-player.x))-a.w/(280+Math.abs(a.x-player.x)))[0];
  if(!target)return false;
  rideTo(target);
  if(target.tax && s.tax) visitTreasury();
  step(target.resident ? .7+Math.min(target.resident.held,16)*.1 : .9);
  return true;
}
function sendArmy() {
  if(convoy)return sendConvoy();
  const canRally=population('archer').length>=[26,35,50,67][s.destroyed] && population('builder').length>=5;
  if(!canRally || game.camp.level<6 ||
    s.waves.some(w=>w.batches?.some(group=>group.name==='collapse')) ||
    s.enemies.some(e=>e.retaliation&&!e.flee&&!e.loot) || s.parties.length ||
    (!['day','dawn'].includes(s.phase)))return false;
  const directions=sides.filter(side=>sites('portal').some(p=>p.level && p.side===side))
    .sort((a,b)=>sites('portal').filter(p=>p.level&&p.side===a).length-sites('portal').filter(p=>p.level&&p.side===b).length);
  for(const side of directions){
    const knights=population('knight',side);
    if(!knights.length && hire('knight','shield',1,side))return true;
    if(!knights.length)continue;
    const flag=near('standard',side);
    const ready=game.rallyLeaders(flag);
    if(!ready.length)continue;
    const knight=ready.find(p=>p.held<3);
    if(knight && player.coins>=5 && giveCoin(knight))return true;
    if(purchase(near('standard',side)))return true;
  }
  return false;
}
const provisions=new Map();
function sendConvoy() {
  if(game.camp.level<6 || !['day','dawn'].includes(s.phase) ||
     population('archer').length<[13,17,23,32][s.destroyed] || population('builder').length<4)return false;
  const directions=sides.map(side=>({side,fort:near('standard',side),
    portals:sites('portal').filter(p=>p.level && p.side===side)}))
    .filter(a=>a.portals.length && !a.fort.hidden)
    .sort((a,b)=>a.portals.length-b.portals.length ||
      Math.abs(closest(a.portals,center).x-center)-Math.abs(closest(b.portals,center).x-center));
  for(const {side,fort} of directions){
    const shields=sites('shield').filter(b=>b.side===side);
    const knights=population('knight',side);
    if(knights.length+shields.reduce((n,b)=>n+b.stock,0)<2) {
      const rack=shields.find(b=>game.offer(b)?.cost);
      if(!rack)return false;
      if(!population('citizen').length && recruit())return true;
      if(purchase(rack))return true;
    }
    const leaders=game.rallyLeaders(fort);
    if(leaders.length<2)return false;
    if(leaders.some(p=>population('archer').filter(a=>a.knightId===p.id).length<3))return false;
    const supply=leaders.find(p=>p.held<6 && (provisions.get(p.id)||0)<s.elapsed && safe(p.x));
    if(supply && player.coins>=10){
      rideTo({x:supply.x-side*28});
      const amount=Math.min(8-supply.held,player.coins-5);
      for(let i=0;i<amount;i++){step(.067,{pay:true});step(.133);}
      rideTo({x:supply.x-side*96});step(1.5);
      provisions.set(supply.id,s.elapsed+180);
      actionCounts.supplyDrops=(actionCounts.supplyDrops||0)+amount;
      return true;
    }
    if(s.time>.37)return false;
    const squad=leaders.map(p=>p.held+'/'+population('archer').filter(a=>a.knightId===p.id).length);
    if(purchase(fort)){
      log('出征',side<0?'西':'东','各队金币/弓手',squad.join('、'),'弓手祝福秒数',Math.round(s.blessing.archerStatue));
      return true;
    }
  }
  return false;
}
let lastDay=0,lastDestroyed=-1;
let lastBait={};
function payOffRaid() {
  // Lay a purse in front of threatened walls while the expedition marches.
  // Greed that pick up these coins leave through the same gate they arrived at.
  const party=s.parties[0];
  if(!party || player.coins<14)return false;
  const attacked=s.destroyed>=3?sides:[party.side];
  for(const side of attacked) {
    if(lastBait[side]===party.id)continue;
    lastBait[side]=party.id;
    const front=game.front(side), target=front+side*120;
    if(!safe(target))continue;
    rideTo({x:target});
    for(let tries=0;tries<4 && game.interaction()&&!game.interaction().disabled;tries++)
      rideTo({x:target+side*(tries+1)*22});
    if(game.interaction()&&!game.interaction().disabled)continue;
    const coins=Math.min(s.destroyed>=3?18:14,player.coins-6);
    for(let i=0;i<coins;i++){step(.07,{pay:true});step(.11);}
    actionCounts.dropCoins=(actionCounts.dropCoins||0)+coins;
    return true;
  }
  return false;
}
function progress(){
  log(s.status, 'camp',game.camp.level,'builders/archers/farmers/knights', ['builder','archer','farmer','knight'].map(r=>population(r).length).join('/'),
    'walls',sides.map(d=>near('wall',d).level).join('/'),'stone',s.stone,'gates',s.destroyed,
    'enemies',s.enemies.length,'treasury',s.tax,'fields',sites('farmField').length);
}
function defendKeep() {
  const nearby = s.enemies.filter(e=>e.hp>0 && !e.flee && !e.loot);
  const ground = nearby.filter(e=>e.kind!=='floater');
  const danger = ground.some(e=>Math.abs(e.x-player.x)<280);
  if(danger) {
    const closestEnemy=closest(ground,player.x);
    const dir=player.x===closestEnemy.x?-closestEnemy.side:Math.sign(player.x-closestEnemy.x);
    const proposed=sides.map(side=>{
      const x=Math.min(s.width-100,Math.max(100,player.x+side*215));
      const routeGap=ground.filter(e=>(e.x-player.x)*side>=0)
        .reduce((d,e)=>Math.min(d,Math.abs(e.x-player.x)),1000);
      return {x,score:Math.min(routeGap,340)+Math.abs(x-player.x)+(side===dir?20:0)};
    }).sort((a,b)=>b.score-a.score);
    rideTo(proposed[0]);
  } else if (Math.abs(player.x-center)>20 && accessible(center))rideTo({x:center});
  if(player.coins<30 && s.tax && safe(center))visitTreasury();
  step(.7);
}
function evadeBreach() {
  const live=s.enemies.filter(e=>e.hp>0 && !e.flee && !e.loot && e.kind!=='floater');
  const walls=sites('wall').filter(w=>w.level>0 && w.hp>0);
  const threat=closest(live.filter(e=>Math.abs(e.x-player.x)<440 &&
    !walls.some(w=>(w.x-player.x)*(w.x-e.x)<0)),player.x);
  if(!threat)return false;
  const dx=Math.sign(player.x-threat.x)||-threat.side;
  let x=player.x+dx*300;
  const limits=[s.westLimit??0,s.eastLimit??s.width];
  x=Math.max(limits[0]+8,Math.min(limits[1]-8,x));
  if(Math.abs(x-player.x)<35)return false;
  if(player.coins>2){step(.067,{pay:true});step(.10);}
  rideTo({x});step(.2);
  return true;
}
for(let action=0; s.status==='playing' && s.day<=maxDays && action<120000; action++) {
  if(s.day!==lastDay||s.destroyed!==lastDestroyed){progress();lastDay=s.day;lastDestroyed=s.destroyed;}
  const gold=player.coins, day=s.phase==='day'||s.phase==='dawn';
  if (!player.crowned && s.crown) {rideTo(s.crown);continue;}
  if(convoy && evadeBreach())continue;
  if(s.parties.length && payOffRaid())continue;
  if(s.finalBattle || s.parties.length || s.waves.some(w=>w.batches?.some(b=>b.name==='collapse')) ||
     s.enemies.some(e=>e.retaliation&&!e.flee&&!e.loot)){defendKeep();continue;}
  if (gold<16 && s.tax && visitTreasury()) {step(.7);continue;}
  if (!game.camp.level) {
    if(purchase(game.camp))continue;
    const startingCoin=closest(s.coins.filter(c=>!c.taken && !c.waterBound),player.x);
    if(startingCoin){rideTo(startingCoin);step(.6);continue;}
  }
  if(s.tutorial && !s.tutorialDone){
    switch(s.tutorial.step){
      case 1:recruit();break;
      case 2:purchase(near('bow'));break;
      case 4:purchase(near('hammer'));break;
      case 6:purchase(closest(sites('wall').filter(b=>game.offer(b)?.cost===1),center));break;
      case 8:step(.4,{move:1,run:true});break;
    }
    step(1);continue;
  }
  if (hire('builder','hammer',1) || hire('archer','bow',2))continue;
  if(gold<12 && gather()) continue;
  if (upgrade('wall',1,-1) || upgrade('wall',1,1))continue;
  if (upgrade('camp',3))continue;
  if (hire('archer','bow',4))continue;
  if(day && secureFarm(-1))continue;
  if (day && upgrade('farm',1,-1))continue;
  if (near('farm',-1)?.level && hire('farmer','scythe',3))continue;
  if (upgrade('wall',2,-1) || upgrade('wall',2,1))continue;
  if (hire('archer','bow',7) || hire('builder','hammer',2))continue;
  if (day && !s.stone && gold>=8 && safe(near('stoneShrine').x) && purchase(near('stoneShrine')))continue;
  if (upgrade('camp',6))continue;
  if (day && near('farm',-1)?.level && upgrade('farm',2,-1))continue;
  if (near('farm',-1)?.level && hire('farmer','scythe',3))continue;
  if (upgrade('catapult',1,-1) || upgrade('catapult',1,1))continue;
  if (hire('archer','bow',11))continue;
  if (upgrade('wall',4,-1) || upgrade('wall',4,1))continue;
  if (convoy && day && population('archer').length>=12 && s.blessing.archerStatue<220 &&
      gold>=9 && accessible(near('archerStatue').x) && purchase(near('archerStatue')))continue;
  if (s.destroyed>=1 && gold>=10 && (fortifyTowers(-1) || fortifyTowers(1)))continue;
  if (sendArmy())continue;
  if(day && secureFarm(1))continue;
  if(day && upgrade('farm',2,1))continue;
  if(near('farm',1)?.level && hire('farmer','scythe',6))continue;
  if ((gold>=6 && hire('builder','hammer',s.destroyed>=1?8:5)))continue;
  if (day && population('archer').length>18 && s.blessing.archerStatue<360 && gold>=9 && accessible(near('archerStatue').x) && purchase(near('archerStatue')))continue;
  if (day && s.destroyed>=2 && s.blessing.builderStatue<360 && gold>=10 && accessible(near('builderStatue').x) && purchase(near('builderStatue')))continue;
  if (gold>=6 && hire('archer','bow',82))continue;
  if (gather())continue;
  if (!day && !inside(player.x))rideTo({x:center});
  step(3);
}
progress();log('FINISH',JSON.stringify(actionCounts), 'gate HP', sites('portal').map(p=>p.hp).join('/'));
if(s.status==='playing')log('截至测试截止日仍未结算');
if(expected && expected!=='either')assert.equal(s.status,expected,'整局回放结局不符');
if(s.status==='won'){
  assert.equal(s.destroyed,4);
  assert(!game.raidIsAttacking(),'攻击中的敌人仍未撤退');
} else assert(!s.player.crowned);
