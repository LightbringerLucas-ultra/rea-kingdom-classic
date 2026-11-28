const assert=require('node:assert/strict');
const trace=require('./third-gate-sortie.json');
const earlierMenu=require('./opposite-inner-menu.json');
assert.equal(trace.commonBeforeEastInnerFall.sha256,earlierMenu.source.sha256);
assert.deepEqual(trace.commonBeforeEastInnerFall.regular,[[-198,100],[106,2],[166,100]]);
assert.deepEqual(trace.menuSave.regular,[[-198,100],[166,100]]);
assert.equal(trace.menuSave.sha256,'c15f6e9909118936070251ea806a9c88a7fefd43fb41dcc1de741e3f1099b4b3');
const m=trace.menuEvents;
assert.ok(m.fell.line<m.moving.line && m.moving.line<=m.pause.line && m.pause.line<m.open.line && m.open.line<m.submit.line && m.submit.line<m.native.line);
assert.match(m.moving.raw,/escorts=4/u);
assert.match(m.pause.raw,/delta=1\.446/u);
assert.match(m.frozen.raw,/:GoToWall/u);
assert.equal(Number(m.submit.raw.split('|')[1])-Number(m.open.raw.match(/frame=(\d+)/u)[1]),30);
const trial=trace.outerAttack;
const e=trial.selected;
assert.ok(e.load.line<e.post.line && e.post.line<e.payment.line && e.payment.line<e.flag.line);
assert.match(e.flag.raw,/day=17\|hour=23\.86308\|.*x=119\.325/u);
assert.match(e.party.raw,/:Charge:2:Right/u);
assert.equal(trial.gateHits['166'].length,21);
let previous=e.flag.line;
for(const [i,[line,day,hour,hp]] of trial.gateHits['166'].entries()){
  assert.ok(line>previous && day===18 && hour>=3.54308 && hour<=6.61314);
  assert.equal(hp,99-i);
  previous=line;
}
assert.ok(previous<e.persisted.line);
assert.deepEqual(trace.diskAfter21Hits.regular,[[-198,100],[166,79]]);
console.log('同一战役已拆两侧内门，东外门21次受击，已保存西外100和东外79。');
