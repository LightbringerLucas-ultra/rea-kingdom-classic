const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const e = require('./reverse-east-siege.json');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

assert.equal(e.build,1062187);
assert.deepEqual(e.sourceRoute,['lastthirtyseven','outersavequarter','menuafterfall','dawnescort','easttip75']);
assert.deepEqual(e.links.map(s => s.ordinary),[
  [[-198,1],[106,76],[166,100]], [[106,76],[166,100]], [[106,76],[166,100]], [[106,75],[166,100]],
]);
for (const [i,s] of e.links.entries()) {
  assert.equal(s.before,e.sourceRoute[i]);
  assert.equal(s.after,e.sourceRoute[i+1]);
  assert.equal(s.sha256,s.restoredSHA256);
}
assert.equal(e.links[0].sha256,'84632fc4e0a62f17e74b4e81f24e8daf679efe873baf9e634099c78ccddaf907');
assert.equal(e.links[1].sha256,'81e2c753b957dcacb470cd27cb47869ee2ab79470d476c124eed00e6ad46aa49');
assert.equal(e.links[2].sha256,'b547af5999a60d8d39bc486cf1155a3c0fcef8601ac7834410bc19fbd84be4ca');
assert.equal(e.links[3].sha256,'dd9ff26711a47f8e0ffabd51b77b1890cb71adcf10c7a018c2a40ae3a9ac8846');
const t = e.traces;
assert.match(t.collapse[1],/event=GateFell.*x=-198\.000\|hp=0/u);
assert.match(t.menu[1],/Menu\.OnButtonSaveAndQuit/u);
assert.match(t.easternOrder[1],/event=AttackOrder.*x=12\.250/u);
assert.match(t.firstArrow[1],/event=GateHit.*x=106\.000\|hp=75/u);
assert.match(t.restored[1],/106\.000:75:False/u);
assert.match(t.company[1],/:Charge:1:Right/u);
assert.match(t.offeredCoin[1],/wallet=1$/u);
let remaining = 75;
let line = 0;
for (const [n,raw] of e.latestHits) {
  assert.ok(n>line && n<=e.sourceCount);
  assert.match(raw,new RegExp(`event=GateHit.*x=106\\.000\\|hp=${--remaining}$`,'u'));
  line=n;
}
const disk = e.bestNumberedSnapshot.ordinary;
assert.deepEqual(disk.map(([x])=>x),[106,166]);
assert.equal(disk[1][1],100);
assert.ok(disk[0][1]>=remaining && disk[0][1]<=65);
const workspace = process.argv[2] || path.resolve(__dirname,'../..');
const fullLog = path.join(workspace,'two-front-classic/easttip75/four-gates-easttip75-observations.log');
if (process.argv[2] || fs.existsSync(fullLog)) {
  for (const file of [...e.links,...e.originalFiles,e.bestNumberedSnapshot]) {
    assert.equal(digest(fs.readFileSync(path.join(workspace,file.path))),file.sha256);
  }
  const lines=fs.readFileSync(fullLog,'utf8').split(/\r?\n/u).slice(0,e.sourceCount);
  assert.equal(digest(lines.join('\n')+'\n'),e.sourcePrefixSHA256);
  assert.deepEqual(lines.flatMap((raw,i)=>raw.includes('|event=GateHit|')?[[i+1,raw]]:[]),e.latestHits);
  for (const key of ['restored','company','offeredCoin','returnForIncome','latestSurvey']) assert.equal(lines[t[key][0]-1],t[key][1]);
}
console.log(`两座西门已倒；同一条原版存档链的东内门已到 ${remaining}，最近的编号存档为 ${disk[0][1]}，东外门仍为100。`);
