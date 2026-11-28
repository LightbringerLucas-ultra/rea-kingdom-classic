const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const e = require('./reverse-east-flank.json');
const prior = require('./reverse-east-siege.json');
assert.equal(e.build, 1062187);
assert.equal(e.previous.sha256,prior.bestNumberedSnapshot.sha256);
assert.equal(e.restore.sha256,e.previous.sha256);
assert.deepEqual(e.previous.ordinary,[[106,55],[166,100]]);
assert.deepEqual(e.intermediate.ordinary,[[106,49],[166,100]]);
assert.deepEqual(e.hits.map(([,r])=>Number(r.match(/event=GateHit.*x=106\.000\|hp=(\d+)$/u)[1])),[49,43]);
assert.ok(e.hits[0][0]<e.hits[1][0]);
assert.match(e.company[1],/:Charge:1:Right/u);
assert.match(e.inputs[1],/wallet=0/u);
assert.match(e.postHitSurvey[1],/106\.000:43:False,166\.000:100:False/u);
assert.match(e.lastSurvey[1],/106\.000:43:False,166\.000:100:False/u);
assert.match(e.outcome[1],/day=19\|hour=20\.74343.*reason=game-over\|won=False/u);
assert.equal(e.closed,true);
const base = process.argv[2] || path.resolve(__dirname,'..');
if(process.argv[2] || fs.existsSync(path.join(base,e.log.path))){
  for(const f of [e.previous,e.restore,e.intermediate,e.log]){
    const raw = fs.readFileSync(path.join(base,f.path));
    assert.equal(createHash('sha256').update(raw).digest('hex'),f.sha256);
  }
  const raw = fs.readFileSync(path.join(base,e.log.path),'utf8').trimEnd().split(/\r?\n/u);
  assert.equal(raw.length,e.log.lines);
  for(const [n,r] of [e.load,e.company,e.inputs,...e.hits,e.postHitSurvey,e.lastSurvey,e.outcome])assert.equal(raw[n-1],r);
  assert.deepEqual(raw.flatMap((r,i)=>r.includes('|event=GateHit|')?[[i+1,r]]:[]),e.hits);
}
console.log('先前双西门存档链的后继，东内门55→49→43，东外门100，第19日20.743失冠。');
