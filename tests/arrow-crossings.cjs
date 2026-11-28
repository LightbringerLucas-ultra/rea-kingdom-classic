const assert=require('node:assert/strict');
const Game=require('../game.js');
const native=require('./original-arrow-crossings.json');
const U=40,dt=1/50;
for(const [name,kind,height,immune,perfect,expectFront,expectRear] of native.cases){
  const game=new Game('arrow-crossings'),s=game.state;
  game.skipTutorial();s.sites=s.sites.filter(b=>b.kind==='camp');s.enemies=[];s.people=[];s.shots=[];s.animals=[];
  game.random=()=>.5;
  const x=game.center,y=4*U;
  const front={id:game.id(),kind,x:x+1.3*U,y:y-height*U,hp:10,dir:1,side:1,invulnerable:immune};
  const rear={id:game.id(),kind:'greed',x:x+3*U,y:y-.3*U,hp:10,dir:1};
  if(kind==='wall'){
    front.level=1;front.y+=.875*U;s.sites.push(front);
  }else if(kind==='archer'){
    front.role='archer';s.people.push(front);
  }else s.enemies.push(front);
  s.enemies.unshift(rear); // A more distant fixture can be first in the entity list.
  game.launch(x,y,rear,'arrow',perfect?2:1,-1,perfect);
  const shot=s.shots[0];shot.vx=8.5*U;shot.vy=0;shot.gravityScale=0;
  for(let i=0;i<30 && s.shots.length;i++){
    game.shotTick(dt);
  }
  assert.deepEqual([front.hp,rear.hp],[expectFront,expectRear],name);
  assert(shot.spent,name);
}
console.log('通过：九条隔离原版箭道。首个受伤目标、祝福伤害、免疫和友军穿过、城墙与飞怪的实际轮廓。');
require('./moving-arrows.cjs');
require('./arrow-surfaces.cjs');
