'use strict';
const assert=require('node:assert/strict');
const Game=require('../game.js'), layout=require('../layout.js'), world=require('../world.js');
const transition=require('../scene-transition.js'),scatter=require('../scatter.js');
const variants=require('../scene-variants.js'),regions=require('../forest-regions.js');
const reference=require('./original-grass-start.json');
const f=Math.fround;
for(const c of reference.cases){
  const {map,random}=layout.sceneLayout(c.seed,c.seed),blocks=world.compose(map);
  const clones=transition.cloneSceneBlocks(random,blocks),{objects}=scatter(blocks,random);
  const visual=variants(blocks,objects,random).byScatterIndex;
  const forest=transition.groupForestItems(regions.itemsForScene(blocks,objects,visual),true);
  const ecology=transition.initializeScene(random,{...clones,...forest});
  for(let i=0;i<10;i++)random.next();
  assert.equal(random.words[0]|0,c.afterCoins);
  const states=[];
  const observe={next:()=>random.next(),value:()=>{
    const value=random.value();states.push(random.words[0]|0);return value;
  }};
  const delays=transition.initialGrassDelays(observe,{blocks,authoredGrass:clones.authoredGrass,
    objects,forests:forest.forests,grassBorn:ecology.grassBorn});
  assert.deepEqual([...delays.keys()],c.grass.map(row=>row[0]));
  assert.deepEqual(states,c.grass.map(row=>row[2]));
  assert.equal(random.words[0]|0,c.lastStartState);
  const game=new Game(c.gameSeed??c.seed),s=game.state;
  assert.equal(s.fauna.grass.length,c.grass.length);
  // The 7 authored seeds and all newly connected patches started in the same
  // native frame, before the sampled ride input. Test a clean new game at time zero.
  assert(c.inputFrame>c.startFrame && c.inputTime>c.startTime);
  for(const [x,roll] of c.grass){
    const delay=f(reference.period*f(roll));
    assert.equal(delays.get(x),delay);
    assert.equal(game.grassAt(game.center+(x+4)*40).next,delay);
  }
  for(let i=0;i<30;i++)game.step(1/30,{});
  const restored=Game.load(game.save());
  const schedule=g=>g.state.fauna.grass.map(p=>[p.x,p.next]);
  assert.deepEqual(schedule(restored),schedule(game));
  console.log('原版首批草计时',c.seed,c.grass.length,c.heldOut?'留出地图':'推导地图');
}
