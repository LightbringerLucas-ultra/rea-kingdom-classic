'use strict';
const assert = require('node:assert/strict');
const Game = require('../game.js');
const native = require('./original-troll-pursuit.json');
const unit = 40;
const dt = 1/native.rate;
const kinds = {normal:'greed', armor:'tough', arrow:'tough', near:'greed', dawn:'greed'};

function setup(name, seed=name) {
  const game = new Game('outlying-rider-'+seed);
  game.skipTutorial();
  const s = game.state;
  s.sites=[game.camp];s.people=[];s.enemies=[];s.tools=[];s.coins=[];s.waves=[];
  const nativeToLocal = x => game.center+(x-native.campX)*unit;
  s.player.x=nativeToLocal(native.firstKingX);
  const sample=native.origin[name];
  const actor={id:game.id(),kind:kinds[name],hp:sample.hp,maxHp:sample.hp,x:nativeToLocal(sample.x),y:0,
    side:sample.x>native.campX?1:-1,home:nativeToLocal(sample.x+100),dir:1,cooldown:0};
  s.enemies.push(actor);game.startRaiderMarch(actor);
  return {game,s,actor,at:nativeToLocal};
}
function setRoyal(g,x){g.s.player.x=g.at(x);}
function ticks(g,n){for(let i=0;i<n;i++)g.game.enemyTick(dt);}

for(const name of ['normal','armor','arrow']){
  const g=setup(name), {actor,game}=g,first=native.chaseStarts[name][0];
  // Use the measured interval as a controlled random input for this timing comparison.
  game.random=()=>(first.wait-3)/2;
  ticks(g,native.switchFrame);
  assert(actor.x>g.at(native.origin[name].x) && actor.vx>0);
  assert(native.motion[name].atSave.vx>0 && native.motion[name].turn.vx<0);
  setRoyal(g,native.turnKingX);
  ticks(g,native.saveFrame-native.switchFrame);
  assert(actor.vx>0 && actor.march.chase.direction===1);
  actor.speedLimit=.5*unit;
  const snapshot=game.save(), exact=Game.load(snapshot), restart=Game.loadMenuSave(game.saveForMenu());
  assert.equal(game.save(),snapshot);
  delete actor.speedLimit;
  exact.enemyTick(dt);
  const returning=restart.state.enemies[0];
  assert.equal(returning.vx,0);
  for(let f=0;f<4;f++)restart.enemyTick(dt);
  assert(exact.state.enemies[0].vx>0 && returning.vx<0 && Math.abs(returning.vx)<1.4*unit);
  for(let f=4;f<65;f++)restart.enemyTick(dt);
  assert.equal(returning.vx,-1.88*unit);
  const savedPosition=native.motion[name].atSave.x;
  const resumed=native.resumedSpeeds.find(row=>Math.abs(row.savedX-savedPosition)<.001);
  assert(resumed && resumed.firstMotion.vx<0 && Math.abs(resumed.firstMotion.vx)<1.4);
  assert.equal(resumed.fullMotion.vx,-1.88);
  assert(Math.abs(resumed.fullMotion.time-resumed.firstMotion.time-2)<.05);
  if(name==='arrow'){
    const interval=structuredClone(actor.march.chase);
    ticks(g,95-native.saveFrame);actor.vx=-2.12*unit;game.enemyTick(dt);
    assert(actor.vx>0);ticks(g,102-96);game.launch(actor.x,0,actor,'blade',1,0);
    assert.equal(actor.hp,3);assert.deepEqual(actor.march.chase,interval);
  }
  let frame=name==='arrow'?102:native.saveFrame;
  while(actor.vx>0 && frame<180){game.enemyTick(dt);frame++;}
  assert(Math.abs(frame-native.motion[name].turn.frame)<=2, name+' native '+native.motion[name].turn.frame+' simulated '+frame);
  const savedX=native.motion[name].atSave.x;
  const loaded=native.loadedAtFrame3.find(row=>row.hp===native.origin[name].hp && Math.abs(row.x-savedX)<.18);
  assert(loaded && loaded.direction===-1 && loaded.kingX===native.turnKingX, 'The native fresh process reacquired the rider.');
}
for(let seed=0;seed<16;seed++){
  const g=setup('normal',seed);ticks(g,10);
  const interval=g.actor.march.chase;
  assert(interval.until>=3 && interval.until<=5.15);
  setRoyal(g,native.turnKingX);
  const origin=g.actor.x;ticks(g,40);
  assert(g.actor.x>origin && g.actor.vx>0 && g.actor.march.chase===interval);
  ticks(g,120);assert(g.actor.vx<0);
}
{
  const g=setup('dawn');ticks(g,45);
  assert(g.actor.vx>0);
  g.game.sunriseRaid();g.game.enemyTick(dt);
  assert(g.actor.flee && g.actor.action==='flee');
  assert(native.interruptions.dawn[1].state==='Retreat');
}
{
  const g=setup('near');ticks(g,60);
  const originalInterval=g.actor.march.chase;
  setRoyal(g,native.turnKingX);
  g.actor.x=g.s.player.x+1.4*unit;g.actor.vx=0;
  g.game.enemyTick(dt);
  assert(g.actor.charging && g.actor.vx<0 && g.actor.march.time<originalInterval.until);
  assert(native.interruptions.near.find(e=>e.frame===227).vx<0);
}
{
  const g=setup('normal');ticks(g,2);
  // The crown is on the opposite side of the raider from its un-crowned rider.
  g.s.player.crowned=false;g.s.player.x=g.actor.x+50*unit;
  g.s.crown={x:g.actor.x-10*unit,y:0,landed:true,lock:0};
  let steps=0;
  while(g.s.status==='playing' && steps++<1000)g.game.enemyTick(dt);
  assert.equal(g.s.status,'lost');assert.equal(g.actor.loot,'crown');
  const {near}=native.interruptions;
  assert(near.find(e=>e.frame===307).vx<0);
  const last=near.at(-1);assert(last.kingX>last.x && last.loot==='Crown(Clone)' && last.state==='Retreat');
}
for(const name of ['regular','blood','recovery','defense','collapse','final'])assert.equal(native.ogresInNativePresets[name].max,0);
assert.equal(native.ogresInNativePresets.killer.max,20);
console.log('原机营外普通与披甲追击、保留与重选方向、伤后择向、近身反冲、日出撤退和拾冠通过。');
