const assert=require('node:assert/strict');
const trial=require('./ordinary-two-front.json');

const allFull=[[-198,100],[-146,100],[106,100],[166,100]];
assert.deepEqual(trial.start.regular,allFull);
assert.deepEqual(trial.resume.regular,[[-198,100],[-146,100],[106,76],[166,100]]);
assert.deepEqual(trial.westAtFifty.regular,[[-198,100],[-146,50],[106,76],[166,100]]);
assert.deepEqual(trial.afterWestFall.regular,[[-198,100],[106,76],[166,100]]);
assert.equal(trial.resume.sha256,'942ba101dabd73461cdfe93276486177ab9e047a4ff723f8bddaae2dd72d575d');
assert.equal(trial.afterWestFall.sha256,'ee58bc58483dfae9b06572d45528a8d2581dcc8833bf276fb9e04b0523146f5e');
assert.ok(trial.beforeResume.selected.transfer.raw.includes(trial.resume.file));
assert.ok(trial.afterResume.selected.three.raw.includes(trial.afterWestFall.file));
function checkHits(rows,baseline,final){
  assert.equal(rows.length,baseline-final);
  let prev=0;
  for(let i=0;i<rows.length;i++){
    const [line,day,hour,hp]=rows[i];
    assert.ok(line>prev && day>0 && hour>=0 && hour<24);
    assert.equal(hp,baseline-i-1);
    prev=line;
  }
}
checkHits(trial.beforeResume.gateHits['106'].filter(row=>row[0]<trial.beforeResume.selected.transfer.line),100,76);
checkHits(trial.afterResume.gateHits['-146'],100,0);
assert.ok(trial.beforeResume.selected.easternOrder.line<trial.beforeResume.gateHits['106'][0][0]);
assert.ok(trial.afterResume.selected.westernOrder.line<trial.afterResume.gateHits['-146'][0][0]);
assert.match(trial.afterResume.selected.fourEach.raw,/:4:Left/);
assert.match(trial.afterResume.selected.fourEach.raw,/:4:Right/);
assert.ok(trial.afterResume.selected.fell.line>trial.afterResume.gateHits['-146'].at(-1)[0]);
console.log('已核验同一存档链，东内门24次受击，西内门100次受击后倒下，磁盘留有3座普通门。');
