const assert=require('node:assert/strict');
const fs=require('node:fs'); const path=require('node:path'); const {createHash}=require('node:crypto');
const data=require('./reverse-last-frontier.json');
const third=require('./reverse-third-gate.json');
assert.equal(data.start.sha256,third.output.sha256);
assert.deepEqual(data.start.regular,[[166,100]]);assert.deepEqual(data.dawn.regular,[[166,100]]);
assert.match(data.onLoadWallet[1],/\|wallet=0\|/u);
const purse=entries=>entries.map(([,raw])=>Number(raw.match(/\|wallet=(\d+)\|/u)[1]));
assert.deepEqual(purse(data.tax),[1,2,3,4]);
assert.match(data.eastShieldIntent[1],/target=-2\.094\|wallet=7$/u);
assert.deepEqual(purse(data.purseDuringPurchase),[6,5,4,3,2,1]);
assert.match(data.receipt[1],/day=20\|hour=14\.72834.*x=-2\.094\|purse=1$/u);
assert.match(data.shield[1],/event=ShieldPurchased/);
assert.match(data.outpostIntent[1],/target=118\.575\|wallet=1$/u);
assert.equal(data.outpostReceipts,0);assert.equal(data.gateHits,0);assert.equal(data.orders,0);
assert.match(data.endGates[1],/166\.000:100:False/u);assert.match(data.outcome[1],/day=20\|hour=20\.79655.*reason=game-over\|won=False/u);assert.ok(data.closed);
const base=process.argv[2] || path.resolve(__dirname,'..');
if(process.argv[2] || fs.existsSync(path.join(base,data.trace.path))){
  for(const v of [data.start,data.dawn,data.trace])assert.equal(createHash('sha256').update(fs.readFileSync(path.join(base,v.path))).digest('hex'),v.sha256);
  const raw=fs.readFileSync(path.join(base,data.trace.path),'utf8').trimEnd().split(/\r?\n/u);
  assert.equal(raw.length,data.trace.lines);
  for(const [n,s] of [data.load,data.onLoadWallet,...data.tax,data.eastShieldIntent,...data.purseDuringPurchase,data.receipt,data.shield,data.outpostIntent,data.endGates,data.outcome])assert.equal(raw[n-1],s);
}
console.log('最后东门仍100。原机缴税后逐币买下东盾，次日失冠；此分支没有前哨付款、发兵或门受击。');
