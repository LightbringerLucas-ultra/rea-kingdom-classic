const assert=require('node:assert/strict');
const Game=require('../game.js');
const native=require('./original-after-victory.json');
const frames=native.observations;
const frame=1/30, held={move:1,run:true,pay:true};

// The fixture controls the unresolved blueprint and attacker counts. Unity's
// random draw order is unknown, so compare at matching queue depths.
const game=new Game('victory-credits-1');
game.skipTutorial();
const s=game.state;
s.people=[];s.coins=[];s.tools=[];s.animals=[];
s.finalBattle=true;
game.checkRaidOutcome(true);
assert.equal(s.status,'won');
for(const side of [-1,1])game.queueClassicWave('final',0,side);
const waiting=()=>s.waves.reduce((sum,w)=>sum+w.count,0);
const first=frames[0];
for(let i=0;i<90 && waiting()>first.waiting;i++)game.waveTick(frame);
assert.equal(waiting(),first.waiting);
s.enemies=s.enemies.slice(0,first.attackers);
const actor=s.enemies[0],initialX=actor.x;
game.launch(game.center,70,{x:game.center+90,id:-1},'arrow',1,null,true);
const shot=s.shots[0],shotX=shot.x;
const snapshot=()=>[s.status,s.day,s.time,s.player.x,s.player.coins];
const fixed=snapshot();

for(const row of frames.filter(x=>x.menu!=='Menu')){
  assert.equal(row.clock,false);
  assert.equal(row.day,first.day);
  assert.equal(row.hour,first.hour);
  assert.equal(row.x,first.x);
  // When the two portals emit in the same tick, both emissions are visible
  // together. The total must still be exactly conserved on every tick.
  for(let i=0;i<1500 && waiting()>row.waiting;i++){
    game.step(frame,held);
    assert.equal(waiting()+s.enemies.length,first.waiting+first.attackers);
    assert.deepEqual(snapshot(),fixed);
  }
  assert.equal(waiting(),row.waiting);
  assert.equal(s.enemies.length,row.attackers);
  assert(!s.enemies.some(e=>e.shouldRetreat));
}
assert.notEqual(actor.x,initialX);
assert.notEqual(shot.x,shotX);
assert(s.elapsed>0 && waiting()>0);

// The menu supplies zero scaled simulation time. Its held input never
// advances a projectile, an actor, or one of the pending portal blueprints.
const menu=frames.filter(x=>x.menu==='Menu');
assert(menu.length>=2 && native.elapsedRealSecondsWithoutMovement>=3.9);
const stopped=JSON.stringify(s);
for(const row of menu){
  assert.equal(row.speed,0);
  assert.equal(row.scaled,menu[0].scaled);
  assert.equal(row.waiting,menu[0].waiting);
  assert.equal(row.attackers,menu[0].attackers);
  game.step(frame*row.speed,held);
  assert.equal(JSON.stringify(s),stopped);
}

// Crown theft by one active raider cannot replace an established victory.
const crownGame=new Game('victory-crown');
crownGame.skipTutorial();
const c=crownGame.state;
c.people=[];c.tools=[];c.coins=[];c.finalBattle=true;
crownGame.checkRaidOutcome(true);
c.player.crowned=false;c.crown={x:crownGame.center,y:0,landed:true};
for(const dx of [0,400]){
  c.enemies.push({id:crownGame.id(),kind:'greed',side:1,x:crownGame.center+dx,
    home:crownGame.center+2000,y:0,dir:-1,hp:1,maxHp:1,cooldown:0,action:'walk',flee:false,loot:''});
}
crownGame.step(frame,held);
assert.equal(c.enemies[0].loot,'crown');
assert.equal(c.status,'won');
assert(!c.defeatRetreatOrdered && !c.enemies[1].shouldRetreat);
console.log('胜利演出敌群、在途箭矢、待生成队列及名单结束后的冻结检查通过。');
