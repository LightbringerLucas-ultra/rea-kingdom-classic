const assert=require('node:assert/strict');
const Game=require('../game.js');
function setup() {
 const g=new Game('classic-combat'),s=g.state;g.skipTutorial();
 s.people=[];s.enemies=[];s.animals=[];s.tools=[];s.coins=[];s.shots=[];s.waves=[];s.player.x=g.center+1800;s.player.coins=10;
 s.sites=s.sites.filter(b=>b.kind==='camp');return g;
}
function enemy(g,x,kind='greed',hp=1){const e={id:g.id(),kind,x,y:kind==='floater'?88:0,side:1,home:g.state.width-500,dir:-1,hp,maxHp:hp,cooldown:0,retaliation:false};g.state.enemies.push(e);return e;}
function run(g,method,n){for(let i=0;i<n;i++)g[method](1/30);}
{
  const g=setup(),s=g.state,x=g.center+320;
  const knight=g.person('knight',x,1), raider=enemy(g,x);
  g.random=()=>.9;
  knight.held=2; g.enemyTick(1/30);
  assert.equal(knight.role,'knight');assert.equal(knight.held,2);
  knight.held=1;knight.invulnerable=0;raider.cooldown=0;g.enemyTick(1/30);
  assert.equal(knight.role,'citizen');assert.equal(knight.held,1);assert.equal(s.tools.length,0);
  knight.role='knight';knight.held=0;knight.invulnerable=0;raider.cooldown=0;g.enemyTick(1/30);
  assert.equal(knight.role,'citizen');
}
{
  const g=setup(),s=g.state,x=g.center+200;
  s.player.x=x;s.player.coins=0;
  const raider=enemy(g,x);g.enemyTick(1/30);assert.equal(s.crown.landed,false);
  g.enemyTick(1/30);assert.equal(s.status,'playing','overlapping an airborne crown does not seize it');
  s.player.x+=500;
  for(let frame=0;frame<150 && !s.crown.landed;frame++)g.coinTick(1/30);
  assert(s.crown.landed,'掉冠落地后才可被抢');raider.x=s.crown.x;g.enemyTick(1/30);assert.equal(s.status,'lost');
}
{
  const g=setup(),s=g.state,x=g.center+200;
  const a=g.person('archer',x,1), weak=enemy(g,x+40), strong=enemy(g,x+130,'ogre',20);
  a.timer=0;s.blessing.archerStatue=20;g.random=()=>.5;
  a.enemyScan.last=s.elapsed-.5;
  g.soldierTick(a,0,1/30);assert.equal(a.aim.target,strong.id);assert.equal(a.aim.remaining,.4/3);
  for(let i=0;i<5;i++)g.soldierTick(a,0,1/30);
  assert.equal(s.shots[0].damage,2);assert.equal(a.volley.left,1);
  assert(Math.abs(Math.hypot(s.shots[0].vx,s.shots[0].vy)-340)<1e-6);
}
{
  const g=setup(),s=g.state,x=g.center+200; g.random=()=>.1;
  const target=enemy(g,x+240,'breeder',70);
  g.launch(x,22,target,'stone',15,-1);
  const rock=s.shots[0];
  assert(Math.abs(rock.vy/rock.vx-1.5)<1e-10);
  assert(Math.abs(Math.hypot(rock.vx,rock.vy)-288)<1e-8);
  run(g,'shotTick',7);assert.equal(target.hp,70);
  for(let i=0;i<100 && !rock.bounced;i++)g.shotTick(1/30);
  assert(rock.bounced);assert(rock.vy>0);run(g,'shotTick',100);assert.equal(s.looseStones.length,1);
  const k=setup(),p=k.person('archer',x+155,1);k.random=()=>.1;
  k.launch(x,22,{x:x+240},'stone',15,-1);run(k,'shotTick',100);assert.equal(p.role,'citizen','a friendly stone crossing an archer causes damage');
}
{
const g=setup(),s=g.state,x=g.center+200,hunter=g.person('archer',x,1);const rabbit={id:g.id(),kind:'rabbit',x:x+90,hp:1};s.animals.push(rabbit);
g.launch(x,17,rabbit,'arrow',1,hunter.id,true);run(g,'shotTick',54);assert.equal(s.animals.length,0);assert.equal(s.coins.length,1);assert.equal(hunter.held,0);
const deer={id:g.id(),kind:'deer',hp:2,x:x+80};s.animals.push(deer);g.launch(x,17,deer,'arrow',2,hunter.id,true);deer.x+=250;run(g,'shotTick',80);assert.equal(deer.hp,2);
g.launch(deer.x-80,17,deer,'arrow',2,hunter.id,true);run(g,'shotTick',60);assert.equal(s.coins.length,3);
}
{
const g=setup(),s=g.state,x=g.center+470,e=enemy(g,x,'floater',12);
const knight=g.person('knight',x,1), a=g.person('archer',x+3,1), b=g.person('farmer',x+15,1);
run(g,'enemyTick',230);assert(!knight.captured);assert.equal(e.captives.length,2);
const k=e.x; const aim={x:k,y:0};const sx=k-6;g.launch(sx,80,e,'arrow',12,null,true);run(g,'shotTick',60);assert(!a.captured);assert(!b.captured);assert.equal(s.enemies.length,0);
}
{
const g=setup(),s=g.state,x=g.center+360;s.player.x=x;s.player.coins=0;const e=enemy(g,x);
g.enemyTick(1/30);assert(!s.player.crowned && s.crown);s.player.x=s.crown.x;g.coinTick(1/30);assert(!s.player.crowned);
s.player.x+=500;
  for(let frame=0;frame<150 && !s.crown.landed;frame++)g.coinTick(1/30);
  assert(s.crown.landed,'掉冠落地后才可被抢');assert(s.crown.landed);s.player.x=s.crown.x;g.coinTick(1/30);assert(!s.crown && s.returningCrown && !s.player.crowned);
run(g,'coinTick',32);assert(s.player.crowned && !s.returningCrown);
s.player.grace=0; e.cooldown=0; e.x=s.player.x;g.enemyTick(1/30);assert(s.crown);s.player.x+=500;
  for(let frame=0;frame<150 && !s.crown.landed;frame++)g.coinTick(1/30);
  assert(s.crown.landed,'掉冠落地后才可被抢');
e.x=s.crown.x;g.enemyTick(1/30);assert.equal(s.status,'lost');
}
{
const g=setup(),s=g.state,x=g.center+140;const e=enemy(g,x,'breeder',70);
s.player.x=x-90;s.elapsed=10.1;g.enemyTick(1/30);
assert.equal(e.action,'puke');assert.equal(s.enemies.length,1);
for(let i=0;i<16;i++){s.elapsed+=1/30;g.enemyTick(1/30);}
assert.equal(s.enemies.filter(e=>e.kind==='greed').length,3);
const wall=g.site('wall',e.x,2,1);wall.hp=1;
for(let i=0;i<33;i++){s.elapsed+=1/30;g.enemyTick(1/30);}
assert.equal(wall.wreckLevel,2);assert.equal(wall.level,0);
}
{
const g=setup(),s=g.state,x=g.center+200,p=g.person('archer',x,1);p.held=7;enemy(g,x);g.enemyTick(1/30);assert.equal(p.role,'citizen');assert.equal(s.tools[0].kind,'bow');
const g2=setup(),t=g2.state;const c=g2.site('catapult',g2.center+100,1,1);c.hp=4;c.unitX=g2.front(1)-100; enemy(g2,c.unitX+180);g2.siegeTick(10);assert.equal(t.shots.length,0);
const w=g2.person('builder',c.unitX,1);g2.plan();g2.siegeTick(8);assert.equal(t.shots[0].damage,15);
const wall=g2.site('wall',c.unitX+100,1,1);wall.hp=1;wall.maxHp=30;
g2.plan();assert(c.crew.includes(w.id));assert.equal(w.task,null);
}
{
const g=setup(),s=g.state,x=g.center+350;
const v=g.person('vagrant',x,1);g.coin(x);g.peopleTick(1/30);assert.equal(v.role,'vagrant');
s.player.x=x-12;s.player.dir=1;
g.updateTender(.04,{pay:true});g.updateTender(.03,{pay:false});assert(s.coins.at(-1).droppedByPlayer);
for(let i=0;i<24 && v.role==='vagrant';i++){g.peopleTick(1/30);g.coinTick(1/30);}
assert.equal(v.role,'citizen');
const v2=g.person('vagrant',x-75,1);s.player.x=v2.x;
g.updateTender(1/30,{pay:true});assert.equal(v2.role,'vagrant');assert(!s.tender);
for(let i=0;i<24 && v2.role==='vagrant';i++){g.peopleTick(1/30);g.coinTick(1/30);}
assert.equal(v2.role,'citizen');
const knight=g.person('knight',x+300,1);const origin=knight.x;g.coin(knight.x+100,0,0);
for(let i=0;i<180;i++){g.peopleTick(1/30);g.coinTick(1/30);}
assert(knight.x>origin);assert.equal(knight.held,1);knight.held=8;g.coin(knight.x,0,0);g.collectForPerson(knight);assert.equal(knight.held,8);
}
console.log('PASS ballistics, physical loot, dual abduction, airborne crown and first claimant, boss and wall, disarm, siege during a breach, dropped-coin recruitment and knight provisioning');
require('./troll-loot.cjs');
