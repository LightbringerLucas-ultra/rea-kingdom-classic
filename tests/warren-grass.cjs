'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const root=path.resolve(process.argv[2] || path.join(__dirname,'..'));
const Game=require(path.join(root,'game.js'));
const {MapRandom}=require(path.join(root,'layout.js'));
const native=require('./original-warren-grass.json');
const {keys}=require('./first-night/固定种子首夜原机.json');
const inputs=new Map(keys.map(([f,move,pay])=>[f,{move,pay:!!pay}]));
const unit=(s,x)=>(x-s.campX)/40-4;
const grass=(s,x)=>s.fauna.grass.find(c=>unit(s,c.x)===x);
const tall=s=>s.fauna.grass.filter(c=>c.tall&&Math.abs(unit(s,c.x))<=21).map(c=>unit(s,c.x));
function replay(reference,measuredTimers){
  const game=new Game(reference.seed),s=game.state;
  const original=s.fauna.grass.map(c=>[unit(s,c.x),c.variant,c.stage,+c.tall]).sort((a,b)=>a[0]-b[0]);
  assert.deepEqual(original,reference.cells,'initial native patches');
  if(measuredTimers){
    const clock=new Map(reference.startup.map(([x,roll])=>[x,Math.fround(Math.fround(roll)*15)]));
    for(const c of s.fauna.grass)c.next=s.elapsed+clock.get(unit(s,c.x));
  }
  const seen=new Set();
  const resumed=[];
  let heldInput={},existed=false;
  const bow=s.sites.find(b=>b.kind==='bow');
  function tick(input){
    const priorLevel=bow.level;
    game.step(1/30,input);
    for(const copy of resumed)copy.step(1/30,input);
    for(const x of tall(s))seen.add(x);
    existed ||= s.animals.some(a=>a.kind==='rabbit'&&unit(s,a.home)===1);
    if(!priorLevel && bow.level){
      assert.equal(grass(s,1),undefined,'remove the nest on the frame the shop opens');
      assert.ok(s.animals.some(a=>a.kind==='rabbit'&&unit(s,a.home)===1),'the first litter survives removal');
    }
  }
  for(let i=0;s.intro.stage!=='ride';i++)tick({move:i>=314?1:0});
  for(let f=1;f<=1661;f++){
    heldInput=inputs.get(f-1)??heldInput;
    tick(heldInput);
    if(f===1000){
      const c=grass(s,1);
      assert.ok(c);
      assert.ok(c.tall,'third near-camp nest before the bow shop');
    }
    if(f===1000 || f===1500)resumed.push(Game.load(game.save()));
  }
  for(const copy of resumed){
    assert.deepEqual(copy.state.fauna,s.fauna,'ecology after save and reload');
    assert.deepEqual(copy.state.animals,s.animals,'animals after save and reload');
  }
  assert.ok(s.sites.find(b=>b.kind==='bow'&&b.level>0));
  assert.equal(grass(s,1),undefined,'completed bow shop cleared its footprint');
  assert.ok(grass(s,2.5),'standing grass to the east of the shop survives');
  assert.ok(grass(s,-1.5),'standing grass to the west of the shop survives');
  assert.ok(existed,'third nest produced a rabbit before opening the shop');
  assert.deepEqual([...seen],reference.clumps.map(([x])=>x),'observed clumps in order');
  assert.deepEqual(tall(s).sort((a,b)=>a-b),reference.birthNests.filter(x=>x!==1));
}
for(const reference of native.cases){
  // Look up by complete startup word. This also checks which PRNG produced
  // the native samples, independently of the learning edition's ecology RNG.
  const rng=new MapRandom(reference.seed),words=new Map();
  for(let i=1;i<20000;i++){const value=rng.value();words.set(rng.words[0]|0,[i,value]);}
  const draws=reference.startup.map(([,roll,word])=>{
    const v=words.get(word);
    assert.ok(v&&Math.abs(v[1]-roll)<.000001);
    return v[0];
  });
  for(let i=8;i<draws.length;i++)assert.equal(draws[i]-draws[i-1],2,'expanded grass startup draw spacing');
  replay(reference,false);
  replay(reference,true);
  console.log(reference.seed,reference.cells.length,'原始草块；独立开局与实测计时对照、正常存读均通过');
}
