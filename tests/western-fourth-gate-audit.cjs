const assert = require('node:assert/strict');
const data = require('./western-fourth-gate-audit.json');
const {files, ancestry, singleGateRuns, otherTerminatedRoutes} = data;
const onlyWest = [[-198, 100]];
const start = 'runtime-four-gates-1062187/progress-points/day-11-L09690e.dat';
const runNames = ['earlyoneleft17','homecompany18','lastwest18','oneleftmenu','onewest17','readyfront16','reservewest35','reservewest70','richeast16','trailreturn17','vanguard85'];
const sha256 = /^[0-9a-f]{64}$/u;
assert.equal(data.build, 1062187);
assert.equal(files[start].sha256,'79c6b71a0763db80b964130606ff930d0cbc3baaa203c40f750aa18a254d5cda');
assert.deepEqual(files[start].regular,[[-198,100],[-146,100],[106,100],[166,100]]);
assert.deepEqual(singleGateRuns.map(row=>row.tag),runNames);
assert.equal(Object.keys(files).length,27);
assert.equal(Object.keys(ancestry).length,19);
const endings = new Map();
let observations = 0;
for(const run of singleGateRuns){
  let tag = run.tag;
  const visited = new Set();
  while(true){
    assert.ok(!visited.has(tag));visited.add(tag);
    const link = ancestry[tag];
    assert.equal(files[link.source].sha256,link.copiedSha256);
    if(link.source===start)break;
    assert.match(link.source,/^two-front-classic\/[^/]+\/progress-points\//u);
    tag=link.source.split('/')[1];
  }
  assert.equal(run.exitCode,0);
  assert.equal(run.originalSourceUnchanged,true);
  assert.match(run.traceSha256,sha256);
  assert.match(files[run.disk].sha256,sha256);
  assert.deepEqual(files[run.disk].regular,onlyWest);
  const [line, reason, day, hour] = run.end;
  assert.ok(run.entered[0] <= line && line <= run.lines && Number(day)>=17 && Number(hour)>=0 && Number(hour)<24);
  endings.set(reason,(endings.get(reason)||0)+1);
  assert.deepEqual(run.westernOrders,[]);
  assert.deepEqual(run.westernHits,[]);
  assert.deepEqual(run.eligibleWesternFlags,[]);
  if(run.westernSurveyCount){
    assert.deepEqual(run.westernGateStates,['-198.000:100:False']);
    assert.match(run.lastWesternSurvey[1],/-198\.000:100:False/u);
    assert.equal(Number(run.closestKingToWest[2].match(/\|playerX=([\d.-]+)/u)[1]),run.closestKingToWest[0]);
    observations+=run.westernSurveyCount;
  }else{assert.equal(reason,'menu-save-and-quit');}
}
assert.deepEqual(Object.fromEntries(endings),{'menu-save-and-quit':2,'game-over':8,'verified-native-save':1});
assert.equal(observations,440);
const outermost=singleGateRuns.filter(r=>r.closestKingToWest).sort((a,b)=>a.closestKingToWest[0]-b.closestKingToWest[0])[0];
assert.equal(outermost.tag,'onewest17');
assert.equal(outermost.closestKingToWest[0],-120.164);
assert.equal(otherTerminatedRoutes.length,9);
for(const [, , , , remaining, trace] of otherTerminatedRoutes){assert.ok(remaining.length>=2);assert.match(trace,sha256);}
const alternative=otherTerminatedRoutes.find(r=>r[0]==='earlyouter15');
assert.deepEqual(alternative[4],[[-198,5],[106,76],[166,100]]);
console.log('已验11段同源单门记录、440次西侧巡查和11份终点磁盘读数。西外门均为100，未记录西侧发兵或命中。另9段策略实验各自计数。');
