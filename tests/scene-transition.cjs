const assert = require('node:assert/strict');
const path = require('node:path');
const {cases} = require('./original-scene-transition.json');
const study = path.resolve(process.argv[2] || path.join(__dirname,'..'));
const {MapRandom,generate} = require(path.join(study,'layout.js'));
const {compose} = require(path.join(study,'world.js'));
const scatter = require(path.join(study,'scatter.js'));
const randomize = require(path.join(study,'scene-variants.js'));
const {itemsForScene,groupItems} = require(path.join(study,'forest-regions.js'));
const {cloneSceneBlocks,initializeScene} = require(process.argv[3] || path.join(study,'scene-transition.js'));
const word = r => r.words[0] | 0;
const close = (a,b,eps,where) => assert.ok(Math.abs(a-b)<=eps,where+' '+a+' / '+b);
function capture(random) {
  const wrapper = {words:random.words,events:[]};
  for (const method of ['value','integer','range']) {
    wrapper[method] = (...args) => {
      const value = random[method](...args);
      wrapper.events.push([value,word(random)]);
      return value;
    };
  }
  return wrapper;
}
function compareEvents(actual,expected,where) {
  assert.equal(actual.length,expected.length,where+' call count');
  actual.forEach(([value,state],i) => {
    assert.equal(state,expected[i][1],where+' state #'+i);
    close(value,expected[i][0],.000002,where+' value #'+i);
  });
}
for (const c of cases) {
  const r = new MapRandom(c.seed);
  for(let i=0;i<129;i++) r.next();
  const blocks = compose(generate(r));
  assert.equal(word(r),c.phase['LevelLayout.Generate.after']);
  assert.deepEqual(blocks.map(b=>b.kind),c.blocks.map(b=>b[0]));
  const first = capture(r), cloned = cloneSceneBlocks(first,blocks);
  compareEvents(first.events,c.cloneDraws,c.seed+' clones');
  assert.equal(word(r),c.phase['Level.AddScatteredObjects.before']);
  assert.equal(first.events.filter((event,i) => event[1] !== (i ? first.events[i-1][1] : c.blocks[0][2])).length,100);
  assert.deepEqual(cloned.placements.map(b=>b.x),c.blocks.map(b=>b[1]));
  assert.deepEqual(cloned.grassSeeds.map(b=>[b.x,b.variant]),c.initialGrass);
  assert.deepEqual(cloned.villagers.map(v=>v.x).sort((a,b)=>a-b),c.activeVillagers);
  assert.deepEqual([cloned.worldBounds.left,cloned.worldBounds.right],c.worldBounds);
  assert.equal(cloned.introCameraX,c.camera);
  const placed = scatter(blocks,r);
  assert.equal(word(r),c.phase['Level.AddScatteredObjects.after']);
  const choices = randomize(blocks,placed.objects,r);
  assert.equal(word(r),c.phase['Randomizer.RandomizeChildren.after']);
  const items = itemsForScene(blocks,placed.objects,choices.byScatterIndex);
  const {groups,created} = groupItems(items);
  assert.equal(groups.length,c.forests.length);
  groups.forEach((g,i) => {
    close(g.left,c.forests[i][0],.00012,c.seed+' forest west '+i);
    close(g.right,c.forests[i][1],.00012,c.seed+' forest east '+i);
  });
  const second = capture(r);
  const scene = initializeScene(second,{...cloned,forests:groups,populationCount:created});
  compareEvents(second.events,c.managerDraws,c.seed+' managers');
  assert.equal(word(r),c.phase['Kingdom.SpawnStartingCoins.before']);
  assert.deepEqual(scene.grassBorn.map(b=>[b.x,b.variant]),c.newGrass);
  assert.deepEqual(scene.grass.map(p=>[p.x,p.variant,p.stage,0]).sort((a,b)=>a[0]-b[0]),c.grassState);
  scene.forestIntervals.forEach((interval,i) => close(interval,c.forestIntervals[i],.000002,c.seed+' forest timer '+i));
  scene.deer.forEach((deer,i) => {
    close(deer.x,c.deer[i][0],.000008,c.seed+' deer #'+i);
    assert.equal(deer.facing,c.deer[i][1]);
  });
  // Verify the new-games stream carries straight through the ten coin placements.
  const west=Math.max(...groups.filter(g=>g.right < -4).map(g=>g.right));
  c.coins.forEach(([x,state],i)=>{
    const coin=r.range(Math.fround(west+2),-8);
    close(coin,x,.00012,c.seed+' opening coin #'+i);
    assert.equal(word(r),state);
  });
  assert.equal(word(r),c.phase['Kingdom.SpawnStartingCoins.after']);
  console.log(c.seed+' / 100 clone advances / '+created+' forests / '+scene.grassBorn.length+' new grass / 2 deer / 10 coins');
}
