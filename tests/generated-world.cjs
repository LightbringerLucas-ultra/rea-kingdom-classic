// Start through the ordinary game entry point. Each forest rectangle was also
// read independently from a running original at the instant it placed the coins.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const Game=require('../game.js');
const native=require('./original-scene-transition.json').cases;
const forests=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'original-generated-forests.json.gz'))));
const bounds=(a,b)=>a[0]-b[0]||a[1]-b[1];
const maxError=(a,b)=>Math.max(...a.map((n,i)=>Math.abs(n-b[i])));
const rows=[];
for(const c of native){
  const g=new Game(c.seed),s=g.state,x=n=>(n-g.center)/40-4;
  const fixture=forests.samples.find(sample=>sample.seed===c.seed);
  const trees=s.sites.filter(b=>b.kind==='forest');
  const rectangles=[...s.forestFoliage.map(p=>[x(p.left),x(p.right)]),...trees.map(t=>[x(t.x)-4,x(t.x)+4])].sort(bounds);
  const expected=fixture.items.map(item=>item.slice(2,4)).sort(bounds);
  assert.equal(rectangles.length,expected.length);
  let rectangleError=0;
  for(const [i,pair] of rectangles.entries())rectangleError=Math.max(rectangleError,maxError(pair,expected[i]));
  assert(rectangleError<.00008,c.seed+' ForestItem '+rectangleError);
  const groupErrors=s.groves.map(r=>[x(r.left),x(r.right)]).sort(bounds).map((row,i)=>maxError(row,fixture.phases.coin.groves[i]));
  assert.equal(groupErrors.length,fixture.phases.coin.groves.length);assert(Math.max(...groupErrors)<.00012);
  assert.deepEqual(s.fauna.grass.map(p=>[x(p.x),p.variant,p.stage,Number(p.tall)]).sort(bounds),c.grassState);
  assert.deepEqual(s.people.map(p=>x(p.x)).sort((a,b)=>a-b),c.activeVillagers);
  assert.equal(s.people.filter(p=>p.settler).length,2);
  assert.equal(s.fauna.herds.length,c.forestIntervals.length);
  assert(maxError(s.fauna.herds.map(h=>h.interval),c.forestIntervals)<.000002);
  assert.equal(s.animals.length,2);
  for(const [i,deer] of s.animals.entries()){
    assert(Math.abs(x(deer.x)-c.deer[i][0])<.000008);assert.equal(deer.dir,c.deer[i][1]);
  }
  const coins=s.coins.filter(p=>p.opening).map(p=>x(p.x));
  assert.equal(coins.length,10);
  const coinError=maxError(coins,c.coins.map(p=>p[0]));assert(coinError<.000004);
  const edge=()=>x(Math.max(...s.groves.filter(r=>r.right<g.center).map(r=>r.right)));
  const phases={coin:edge()};
  for(const phase of ['play','later']){
    const end=fixture.phases[phase].seconds-fixture.phases.coin.seconds;
    while(s.elapsed+1/30<=end+1e-8)g.step(1/30,{move:1});
    phases[phase]={original:fixture.phases[phase].left,study:edge()};
  }
  rows.push({seed:c.seed,forestItems:rectangles.length,trees:trees.length,grass:c.grassState.length,
    maxItemError:rectangleError,maxGroveError:Math.max(...groupErrors),maxCoinError:coinError,west:phases});
}
if(require.main===module && process.argv.includes('--record')){
  fs.writeFileSync(path.join(__dirname,'同种子新局对照.json'),JSON.stringify(rows,null,2)+'\n');
}else assert.deepEqual(rows,require('./同种子新局对照.json'));
console.log('已通过六局普通开局，逐件核对林地、草、16 名流民、初始鹿和 60 枚金币。');
