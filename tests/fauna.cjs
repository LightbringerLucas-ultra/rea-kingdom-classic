const assert=require('node:assert/strict');
const Game=require('../game.js');
const U=40;
function fixture(seed,forest=false) {
  const game=new Game(seed);
  game.skipTutorial();
  const s=game.state,c=game.center;
  s.sites=[game.camp];s.animals=[];s.people=[];s.coins=[];
  s.westLimit=c+10*U;s.eastLimit=c+50*U;
  s.groves=forest?[{key:1,left:c+10*U,right:c+30*U},{key:2,left:c+55*U,right:c+95*U}]:[];
  delete s.fauna;game.initializeFauna(forest?[]:[c+25*U]);
  return game;
}
function advance(g,seconds) {
  for(let i=0;i<Math.round(seconds*30);i++){g.state.elapsed+=1/30;g.animalTick(1/30);}
}
{
  const g=fixture('tall-grass');
  const {fauna,animals}=g.state;
  assert.equal(animals.length,0);
  advance(g,16);
  const clumps=fauna.grass.filter(c=>c.tall).sort((a,b)=>a.x-b.x);
  assert(clumps.length>=3);
  for(let i=1;i<clumps.length;i++)assert(clumps[i].x-clumps[i-1].x>=8*U);
  assert.equal(animals.length,0);
  advance(g,95);
  for(const c of clumps) {
    const rabbits=animals.filter(a=>a.source===c.colony);
    assert.equal(rabbits.length,3);
    for(const a of rabbits){assert.equal(a.home,c.x);assert(Math.abs(a.x-a.home)<=5*U);}
  }
  const before=animals.length;
  g.dawn();assert.equal(animals.length,before);
  const c=clumps[1],wall=g.site('wall',c.x,1);
  advance(g,.35);
  assert.equal(g.grassAt(c.x),undefined);
  assert(g.state.animals.some(a=>a.source===c.colony));
  assert(!fauna.grass.some(p=>p.tall && Math.abs(p.x-c.x)<3*U));
  wall.level=0;advance(g,65);
  assert(g.grassAt(c.x));
  const loaded=Game.load(g.save());
  advance(g,25);advance(loaded,25);
  assert.deepEqual(loaded.state.fauna,g.state.fauna);
  assert.deepEqual(loaded.state.animals,g.state.animals);
}
{
  const g=fixture('forest-width',true),s=g.state;
  advance(g,9);
  assert.equal(s.animals.length,0);
  advance(g,23);
  assert.equal(s.animals.length,2);
  for(const a of s.animals){assert.equal(a.kind,'deer');assert(a.home>=s.groves[1].left && a.home<=s.groves[1].right);}
  // Losing part of the forest stops regeneration. Existing deer remain alive.
  s.groves[1].right=s.groves[1].left+18*U;
  advance(g,35);assert.equal(s.animals.length,2);
}
{
  const g=fixture('deer-threat'),s=g.state;
  const x=g.center+30*U;
  const deer={id:g.id(),x,home:x,dir:1,hp:2,kind:'deer',timer:10,mode:'look'};
  s.animals.push(deer);s.player.x=x-2.75*U;s.player.moving=false;
  advance(g,.3);assert.equal(deer.x,x);
  s.player.moving=true;advance(g,.55);
  assert.equal(deer.mode,'run');assert(deer.x>x+U/2);
  const position=deer.x;advance(g,.1);assert(Math.abs(deer.x-position-2.63*U*.1)<1e-8);
  s.player.moving=false;deer.x=x;deer.startleX=x+U;advance(g,1/30);
  assert.equal(deer.dir,1); // A very close threat is crossed, which allows herding.
  deer.x=x;deer.hp=2;
  function shoot(){
    s.shots.push({id:g.id(),kind:'arrow',owner:-1,target:deer.id,sourceX:x-200,x:x-12,y:12,
      vx:540,vy:0,age:0,damage:1,perfect:true,fallsInWater:false,hitIds:[]});
    g.shotTick(1/30);
  }
  shoot();assert.equal(deer.hp,1);assert.equal(deer.startleX,x-200);
  shoot();assert.equal(s.animals.length,0);assert.equal(s.coins.filter(c=>c.hunt).length,2);
}
console.log('通过：草地连片扩展、七级高草间距、兔子补充、林宽鹿群、受惊奔跑、狩猎落币与生态读档。');
