const assert=require('node:assert/strict');
const evidence=require('./opposite-inner-gates.json');
const parent=require('./ordinary-two-front.json');
assert.equal(evidence.parentEvidence,'ordinary-two-front.json');
assert.equal(evidence.sourceLines.westFell.raw,parent.afterResume.selected.fell.raw);
assert.ok(evidence.sourceLines.westFell.line<evidence.sourceLines.resume.line);
assert.deepEqual(evidence.resume.regular,parent.afterWestFall.regular);
assert.equal(evidence.resume.sha256,'61666e7b7474df8c9171c337305f7457a20854848934907e1f994440df46e362');
const data=evidence.afterResume;
assert.ok(data.selected.wall.line<data.selected.order.line);
assert.ok(data.selected.order.line<data.gateHits['106'][0][0]);
assert.equal(data.gateHits['106'].length,76);
let previous=0;
for(const [i,[line,day,hour,hp]] of data.gateHits['106'].entries()){
  assert.ok(line>previous && day===16 && hour>=12 && hour<=18);
  assert.equal(hp,75-i);
  previous=line;
}
assert.ok(previous<data.selected.fell.line && data.selected.fell.line<data.selected.crown.line);
assert.match(data.selected.fell.raw,/hour=17\.89129\|.*event=GateFell\|.*x=106\.000\|hp=0/u);
assert.deepEqual(evidence.atFinalEastHit.regular,[[-198,100],[166,100]]);
assert.ok(evidence.atFinalEastHit.rifts.includes(-146));
assert.equal(evidence.atFinalEastHit.sha256,'50ef9db38212b3afc0c864c0ae3fdbc97b81d85cd1bb4fcc8b3962c24bb362ff');
console.log('原版同一场的两个方向内门均已攻破，落门断点只余西外、东外两座普通门。');
