const assert = require('node:assert/strict');
const Game = require('../game.js');
const ref = require('./original-western-outpost.json');
const reload = require('./original-collapse-reload.json');

assert.equal(ref.lineage.source,reload.beforeRift.saveSha256);
assert.deepEqual(ref.paid.map(p=>Number(p.x)),[-21,-26.21]);
assert.deepEqual(ref.built.map(p=>[p.x,p.hp,p.level]),ref.paid.map(p=>[p.x,'25','1']));
assert.deepEqual(ref.fell.map(p=>p.x),ref.built.map(p=>p.x).reverse());
assert.equal(ref.after.gates,ref.westFlag.gates);
assert.equal(ref.after.flags,'');
assert.deepEqual(ref.westFlag.flags.split(':'),['-26.960','4','False']);
assert.equal(ref.westFlag.knights,'');
assert(ref.westFlag.line<ref.built[0].line);

const g=new Game('native-western-outpost');g.skipTutorial();
const s=g.state, at=x=>g.center+(Number(x)+4)*40;
s.sites=[g.camp];g.camp.level=6;
for(const name of ['people','enemies','animals','coins','tools','waves','shots'])s[name]=[];
s.player.coins=2;s.time=.21;s.raidDay=s.day;s.raidSchedule=[];
g.groundAt=()=>'grass';
const walls=ref.paid.map(p=>g.site('wall',at(p.x),0,-1));
const flag=g.site('standard',g.center,0,-1);
const portals=ref.after.gates.split(',').map(row=>{
  const [x,hp,outer]=row.split(':');
  const gate=g.site('portal',at(x),1,Math.sign(Number(x)+4));
  gate.outerSpawner=outer==='True';gate.maxHp=gate.hp=Number(hp);return gate;
});
g.plan();
function until(predicate, key={}) {
  for(let i=0;i<4200&&!predicate();i++)g.step(1/30,key);
  assert(predicate());
}
for(const wall of walls){
  s.player.x=wall.x;g.step(1/30);
  until(()=>wall.build>0,{pay:true});
}
assert.equal(s.player.coins,0);
const flagX=Number(ref.westFlag.flags.split(':')[0]);
until(()=>!flag.hidden && Math.abs(flag.x-at(flagX))<.02);
assert(walls.every(w=>w.level===0 && w.build>0));assert.equal(g.offer(flag),null);
g.person('builder',walls[0].x,-1);
until(()=>walls.every(w=>w.level===1));
assert.deepEqual(walls.map(w=>w.hp),ref.built.map(b=>Number(b.hp)));
s.player.x=g.center+40*32;
// The native callbacks record each wall's death but do not identify the
// attacker. Drive both wrecks through normal enemy attacks in the study.
const home=portals.find(p=>!p.outerSpawner && p.x===at(-146));
for(const wall of walls.toReversed()){
  for(let i=0;i<4;i++)s.enemies.push({id:g.id(),kind:'greed',x:wall.x-8,y:0,side:-1,dir:1,home:home.x,hp:1,maxHp:1,cooldown:0});
  until(()=>wall.level===0);
  assert.equal(wall.wreckLevel,1);
}
until(()=>flag.hidden);
assert(portals.every(p=>p.hp===100));
console.log('通过西侧两座木墙的付款、施工期间出现的军旗、25点耐久以及两墙损毁后的撤旗。');
