const assert=require('node:assert/strict');
const Game=require('../game.js');
const U=40, dt=1/30;
const g=new Game('squad-formation');g.skipTutorial();
const s=g.state;
s.people=[];s.enemies=[];s.animals=[];s.coins=[];s.time=.35;s.kingdomSafe=true;s.elapsed=100;
const wall=s.sites.find(b=>b.kind==='wall' && b.side===1 && b.x>g.center+15*U);
wall.level=2;wall.hp=wall.maxHp=50;
const k=g.person('knight',wall.x,1),second=g.person('knight',wall.x-2,1);
const pool=Array.from({length:5},(_,i)=>g.person('archer',wall.x-i*4,1));
g.plan();
const flag=s.sites.find(b=>b.kind==='standard' && b.side===1);
assert(Math.abs(k.goal-flag.x)<=U);assert.equal(k.knightState,'assemble');
const assigned=pool.filter(p=>p.knightId===k.id);
assert.equal(assigned.length,4);assert(assigned.every(a=>a.followGap>=.3*U && a.followGap<=1.5*U));
const at=k.goal;k.x=at;g.plan();s.elapsed+=9;g.plan();assert.equal(k.goal,at);
s.time=.8;g.plan();assert.equal(k.goal,wall.x-1.6*U);assert.equal(second.goal,wall.x-2.1*U);
k.x=k.goal;g.marchPerson(k,dt);assert.equal(k.dir,1);
g.expedition(1);g.plan();
const party=s.parties.find(p=>p.id===k.party),portal=s.sites.find(b=>b.id===party.portal);
assert(party.standOff>=2*U && party.standOff<=4*U);
assert.equal(k.goal,portal.x-party.standOff);
k.dir=-1;const follower=assigned[0];g.marchPerson(follower,dt);assert.equal(follower.goal,k.x+follower.followGap);
// A mobile 1-HP raider cannot distract a bow from a reachable 100-HP gate.
follower.x=portal.x-4*U;follower.timer=0;
const raider={id:g.id(),kind:'greed',x:follower.x+15,hp:1,dir:-1};
s.enemies=[raider];g.soldierTick(follower,0,dt);assert.equal(follower.aim.target,portal.id);
const heavy={...raider,id:g.id(),kind:'breeder',hp:70};s.enemies.push(heavy);
follower.aim=null;g.soldierTick(follower,0,dt);assert.equal(follower.aim.target,portal.id);
follower.aim=null;portal.hp=69;g.soldierTick(follower,0,dt);assert.equal(follower.aim.target,heavy.id);
follower.aim=null;portal.hp=100;raider.hp=101;g.soldierTick(follower,0,dt);assert.equal(follower.aim.target,raider.id);
// Losing the last archer ends the charge, even while its gate is still healthy.
for(const p of assigned){p.captured=true;p.knightRoster=false;}
g.plan();assert.equal(k.party,null);assert.equal(s.parties.length,0);assert.equal(k.knightState,'guard');
// The same formation cancels if the assigned gate falls. Surviving archers keep their leader.
for(const p of assigned){p.captured=false;p.knightRoster=true;p.aim=null;}
k.x=flag.x;g.expedition(1);portal.level=0;g.plan();
assert.equal(k.party,null);assert.equal(follower.knightId,k.id);assert.equal(follower.party,null);
// A short, directional sword sweep checks each victim once and can catch a late arrival.
k.x=g.center;k.timer=0;k.dir=1;s.enemies=[];
const target=(x,hp=15)=>({id:g.id(),kind:'masked',x:k.x+x,hp,dir:-1});
const a=target(14),b=target(20),behind=target(-32),late=target(70);
s.enemies.push(a,b,behind,late);g.soldierTick(k,0,dt);
assert.deepEqual([a.hp,b.hp],[15,15]);g.soldierTick(k,0,dt);assert.deepEqual([a.hp,b.hp],[9,9]);
late.x=k.x+16;for(let i=0;i<8;i++)g.soldierTick(k,0,dt);
assert.deepEqual([a.hp,b.hp,behind.hp,late.hp],[9,9,15,9]);
const paused=k.x;k.goal+=300;g.marchPerson(k,dt);assert.equal(k.x,paused);
const saved=Game.load(g.save());assert.deepEqual(saved.state.people.find(p=>p.id===k.id).slash,k.slash);
// A funded knight blocks facing the attacker for one second. On demotion,
// the shield slot and followers are released immediately.
const h=new Game('blocked-commander');h.skipTutorial();const bgs=h.state;
bgs.people=[];bgs.coins=[];bgs.enemies=[];bgs.tools=[];
bgs.sites=bgs.sites.filter(b=>b.kind==='camp');bgs.player.x=h.center+1800;
const captain=h.person('knight',h.center,1),bow=h.person('archer',h.center-70,1);
const goblin={id:h.id(),kind:'greed',x:h.center+3,y:0,side:1,home:h.center+2000,dir:-1,hp:1,maxHp:1,cooldown:0};
bgs.enemies.push(goblin);captain.held=3;captain.dir=-1;captain.shieldId=9000;
captain.goal=h.center+300;captain.party=bow.party=99;bow.knightId=captain.id;
h.random=()=>.98;h.enemyTick(dt);
assert.equal(captain.role,'knight');assert.equal(captain.dir,1);assert.equal(captain.blockUntil,bgs.elapsed+1);
const start=captain.x;h.marchPerson(captain,dt);assert.equal(captain.x,start);
captain.held=1;captain.invulnerable=0;goblin.cooldown=0;h.enemyTick(dt);
assert.equal(captain.role,'citizen');assert.equal(captain.shieldId,undefined);assert.equal(bow.knightId,null);assert.equal(bow.party,null);
console.log('通过：昼夜编队、随小队转向、驻门射箭、目标优先级、失队撤回、毁门归队、多目标剑击、持币格挡和骑士降职解散。');
