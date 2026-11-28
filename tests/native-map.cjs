const assert=require('node:assert/strict');
const {MapRandom,generate}=require('../layout.js');
const Game=require('../game.js');
const randomSample=require('./original-map-random.json');
const layouts=require('./original-map-layouts.json');
let random;
for(const [seed,mode,step,before,value,after] of randomSample.samples){
  if(!step)random=new MapRandom(seed);
  assert.equal(random.words[0]|0,before);
  const draw=[()=>random.value(),()=>random.integer(0,2147483647),()=>random.integer(-9,17),
    ()=>random.range(-2.125,7.75),()=>random.integer(4,4)][mode];
  assert.equal(draw(),mode===0 || mode===3?Math.fround(value):value);
  assert.equal(random.words[0]|0,after);
}
function comparePlacements(stream,rows){
  let count=0;
  const map=generate(stream,(name,rank,after)=>{
    const [expectedName,expectedRank,expectedAfter]=rows[count++];
    assert.equal(name,expectedName);
    // Unity formats both signed zeroes as "0" in this recording.
    assert(rank===Math.fround(expectedRank));
    assert.equal(after,expectedAfter);
  });
  assert.equal(count,rows.length);
  return map;
}
for(const [seed,rows] of Object.entries(layouts.cases))comparePlacements(new MapRandom(Number(seed)),rows);
for(const world of layouts.startOfNewGame){
  const stream=new MapRandom(world.seed);
  for(let i=0;i<129;i++)stream.next();
  assert.equal(stream.words[0]|0,world.atLayoutEntry);
  const expected=comparePlacements(stream,world.placements);
  const newGame=new Game(world.seed);
  assert.deepEqual(newGame.generateLandmarks(),expected);
  const fromRecorded=new Game(world.seed,expected);
  assert.equal(newGame.save(),fromRecorded.save());
  assert.deepEqual(newGame.state.sites.map(b=>[b.kind,b.x]),Game.load(newGame.save()).state.sites.map(b=>[b.kind,b.x]));
}
console.log('通过：800 次原机随机抽样，40 次原版布局的 920 个逐项地块，以及四个全新原版进程的开局顺序和排名。');
