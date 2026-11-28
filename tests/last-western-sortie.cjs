const assert = require('node:assert/strict');
const evidence = require('./last-western-sortie.json');
const rows = evidence.rows;
assert.equal(evidence.build,1062187);
assert.equal(evidence.source.sha256,'0fc652ebc80529528ce9ff4850074989f72d9b36e4ed3127f8afc3f910ac0e4f');
assert.equal(evidence.source.sha256,evidence.restoredCopySha256);
assert.equal(evidence.unchangedOriginalSave,true);
for(const file of [evidence.source,evidence.wallFundsSave,evidence.preorderDisk]){
  assert.deepEqual(file.regular,[[-198,100]]);assert.match(file.sha256,/^[a-f0-9]{64}$/u);
}
assert.match(rows.start[1],/playerX=-13\.400\|wallet=6.*Left:-12\.471:GoToWall:4/u);
assert.match(rows.wall[1],/hour=5\.652838.*object=Wall0\(Clone\)\|x=-37\.644\|purse=5/u);
assert.match(rows.waiting[1],/flags=-38\.394:4:False/u);
assert.match(rows.fund[1],/action=fund-west-field-column.*wallet=5/u);
const payments=evidence.payments.map(([line,raw])=>{
  assert.ok(line>rows.fund[0] && line<rows.receipt[0]);
  assert.match(raw,/flags=-38\.394:4:True/u);
  return Number(raw.match(/\|wallet=(\d+)/u)[1]);
});
assert.deepEqual(payments,[4,3,2,1]);
assert.match(rows.receipt[1],/hour=10\.08961.*object=Border\(Clone\)\|x=-38\.394\|purse=1/u);
assert.match(rows.order[1],/day=19\|hour=10\.08961.*event=AttackOrder\|type=Border\(Clone\)\|x=-38\.394/u);
assert.deepEqual(evidence.allAttackOrders,[rows.order]);
assert.deepEqual(evidence.allGateHits,[]);
assert.match(rows.firstCharge[1],/-55\.901:Charge:4:Left/u);
assert.match(rows.westmostFour[1],/-131\.202:Charge:4:Left/u);
assert.match(rows.westmostKing[1],/playerX=-141\.301/u);
assert.match(rows.endGate[1],/hour=19\.55657.*-198\.000:100:False/u);
assert.match(rows.endSurvey[1],/regularGates=1.*crowned=False/u);
assert.match(rows.end[1],/reason=game-over\|won=False/u);
let previous=0;
for(const name of ['load','start','wall','waiting','fund','receipt','order','firstCharge','westmostFour','westmostKing','endGate','endSurvey','end']){
  assert.ok(rows[name][0]>previous && rows[name][0]<=evidence.observation.lines);previous=rows[name][0];
}
console.log('第19日四枚西旗投入与实际出征已核对，骑士携四弓到达−131.202，西外门在本段结束时保有100点耐久。');
