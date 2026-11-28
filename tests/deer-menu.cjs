'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const Game=require(path.resolve(process.argv[2]||path.join(__dirname,'..'),'game.js'));
const native=require('./original-deer-menu.json');
const dt=1/30,unit=40;
const before=native.save.states.at(-1),initial=native.reload.states[0];
assert.equal(before.label,'saving');
assert(before.deer.length>0 && before.rabbits.length>0);
assert.equal(initial.label,'first');
assert.equal(initial.deer.length+initial.rabbits.length,0);
const forests=native.reload.forests.filter(f=>f.label==='first');
const fromForest=native.reload.seen.filter(a=>a.kind==='Deer');
assert(forests.every(f=>f.age===0 && f.interval>=9.5 && f.interval<=10.5));
for(const a of fromForest){
  const f=forests.find(f=>f.id===a.forest);
  assert(f && a.x>=f.range[0] && a.x<=f.range[1]);
}
// Recreate the actual post-load forest size and the observed random waits.
// The positions of the new deer remain freely drawn inside each forest.
const controlled=new Game(731615947);
controlled.skipTutorial();
controlled.state.groves=forests.map(f=>({key:f.id,left:f.range[0]*unit,right:f.range[1]*unit}));
const scene=Game.loadMenuSave(controlled.saveForMenu()),s=scene.state;
for(const h of s.fauna.herds) h.interval=forests.find(f=>f.id===h.key).interval;
const seen=new Map(),spawns=[];
for(let f=1;f<=Math.max(...fromForest.map(a=>a.activeFrames));f++){
  scene.advanceRabbits(dt);
  for(const a of s.animals){
    if(a.kind!=='deer'||seen.has(a.id))continue;
    seen.set(a.id,f);
    const herd=s.fauna.herds.find(h=>h.colony===a.source);
    const region=s.groves.find(r=>r.key===herd.key);
    assert(a.home>=region.left && a.home<=region.right);
    spawns.push([f,herd.key]);
  }
}
const sort=(a,b)=>a[0]-b[0]||a[1]-b[1];
assert.deepEqual(spawns.sort(sort),fromForest.map(a=>[a.activeFrames,a.forest]).sort(sort));

// Ordinary map, title input, grazing animals, pause-save, reload and repopulation.
const game=new Game(731615947);
for(let f=0;game.state.intro.stage!=='ride';f++)game.step(dt,{move:f>=314?1:0});
for(let f=0;f<1000;f++)game.step(dt,{});
const hasKind=(s,kind)=>s.animals.some(a=>a.kind===kind && a.hp>0);
assert(hasKind(game.state,'deer') && hasKind(game.state,'rabbit'));
const raw=game.saveForMenu(),exact=Game.load(game.save()),loaded=Game.loadMenuSave(raw);
assert.deepEqual(exact.state.animals,game.state.animals);
assert.deepEqual(exact.state.fauna.herds,game.state.fauna.herds);
assert.equal(loaded.state.animals.length,0);
assert.deepEqual(loaded.state.fauna.herds.map(h=>h.key).sort((a,b)=>a-b),loaded.state.groves.map(g=>g.key).sort((a,b)=>a-b));
assert(loaded.state.fauna.herds.every(h=>h.age===0 && h.next===loaded.state.fauna.populationTime+h.interval));
assert(loaded.state.fauna.herds.some(h=>h.interval!==game.state.fauna.herds.find(k=>k.key===h.key)?.interval));
assert(Game.loadMenuSave(raw).save()===loaded.save());
const oldIDs=new Set(game.state.animals.map(a=>a.id));
let firstDeer=0,firstRabbit=0;
for(let f=1;f<=1400&&!firstRabbit;f++){
  loaded.step(dt,{});
  if(!firstDeer && hasKind(loaded.state,'deer'))firstDeer=f;
  if(!firstRabbit && hasKind(loaded.state,'rabbit'))firstRabbit=f;
}
assert(firstDeer>=285 && firstDeer<=316);
assert(firstRabbit>firstDeer && firstRabbit<1300);
assert(loaded.state.animals.every(a=>!oldIDs.has(a.id)));
console.log('普通菜单前后原机野鹿',before.deer.length,'→',initial.deer.length,'；',spawns.length,'次原机补鹿与森林归属逐帧验证');
