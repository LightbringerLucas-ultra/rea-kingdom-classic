const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const original=require('./开场金币原机.json');
const study=path.resolve(process.argv[2]||path.join(__dirname,'../..'));
const {MapRandom,generate}=require(path.join(study,'layout.js')),Game=require(path.join(study,'game.js'));
const metrics=[];
for(const c of original.cases){
  const x=new MapRandom(c.seed),indices=new Map();
  for(let i=0;i<100000;i++){const word=x.words[0]|0;indices.set(word,indices.has(word)?NaN:i);x.next();}
  const draw=word=>{const n=indices.get(word);assert(Number.isInteger(n));return n;};
  const phases=Object.fromEntries(c.phases.map(([key,word])=>[key,draw(word)]));
  const layout=new MapRandom(c.seed);for(let i=0;i<129;i++)layout.next();generate(layout);
  assert.equal(draw(layout.words[0]|0),phases['LevelLayout.Generate.after']);
  const before=c.coins.map(([,word])=>draw(word)),first=before[0];
  assert.deepEqual(before,Array.from({length:10},(_,i)=>first+i));
  assert.equal(phases['Kingdom.SpawnStartingCoins.before']+1,first);
  assert.equal(phases['Kingdom.SpawnStartingCoins.after'],first+9);
  const replay=new MapRandom(c.seed);for(let i=0;i<first-1;i++)replay.next();
  const left=Math.fround(Math.fround(c.leftForest)+2),right=Math.fround(Math.fround(c.campX)-4);
  const error=c.coins.map(([x])=>Math.abs(replay.range(left,right)-x));assert(Math.max(...error)<.000004);
  const g=new Game(c.seed),local=x=>(x-g.center)/40+c.campX;
  const localEdge=local(Math.max(...g.state.groves.filter(v=>v.right<g.center).map(v=>v.right)));
  const localCoins=g.state.coins.filter(v=>v.opening).map(v=>local(v.x));
  const edgeOnly=localCoins.map(x=>right+(x-right)*(left-right)/(localEdge+2-right));
  const maxDiff=xs=>Math.max(...xs.map((x,i)=>Math.abs(x-c.coins[i][0])));
  const scatter=c.scatterTypeEntries.map(([name,word])=>[name,draw(word)]);
  metrics.push({seed:c.seed,phases,scatter,layoutToFirstCoinExclusive:first-1-phases['LevelLayout.Generate.after'],range:[first,first+9],originalEdge:c.leftForest,studyEdge:localEdge,maxOriginalRangeError:Math.max(...error),maxNaturalGameError:maxDiff(localCoins),maxUsingOnlyMeasuredEdge:maxDiff(edgeOnly)});
}
for(const m of metrics)assert(m.maxNaturalGameError<.000004 && Math.abs(m.originalEdge-m.studyEdge)<.00005);
if(process.argv[3])fs.writeFileSync(path.resolve(process.argv[3]),JSON.stringify(metrics,null,2)+'\n');
else assert.deepEqual(metrics,require('./四局复验.json'));
console.log('通过：4 次原机开局的 40 枚散币，按实测林缘和生成场景后的随机状态复验。');
