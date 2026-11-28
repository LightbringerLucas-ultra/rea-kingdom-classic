const assert=require('node:assert/strict');
const relief=require('./original-western-relief.json');
const preceding=require('./original-western-second-banner.json').cases.returncoin;
const parse=(text)=>Object.fromEntries(text.split('|').filter(v=>v.includes('=')).map(v=>{
  const index=v.indexOf('=');return [v.slice(0,index),v.slice(index+1)];
}));
const gates=text=>text.split(',').map(t=>t.split(':')).filter(([, ,outer])=>outer==='False').map(([x,hp])=>[Number(x),Number(hp)]).sort((a,b)=>a[0]-b[0]);
const paid=(rows,n)=>{
  const purse=rows.map(([,l])=>Number(parse(l).wallet));
  const differences=purse.slice(1).map((v,i)=>v-purse[i]);
  assert.ok(differences.every(d=>d===-1 || d>0));
  assert.equal(differences.filter(d=>d===-1).length,n);
  return purse;
};
assert.equal(preceding.sourceMenuSHA256,relief.menuSaveSHA256);
assert.equal(preceding.westernOuterHits.at(-1)[3],37);
assert.deepEqual(gates(parse(relief.created[1]).portals),[[-198,37],[106,76],[166,100]]);
assert.deepEqual(gates(parse(relief.initial[1]).gates),[[-198,37],[106,76],[166,100]]);
for(const row of relief.commissionedShields){
  assert.equal(parse(row.purchase[1]).item,'ShopShield(Clone)');paid(row.purse,6);
}
for(const row of relief.paidOrders){
  assert.equal(parse(row.order[1]).x,'-100.745');
  assert.ok(row.firstCharge && parse(row.firstCharge[1]).knights.includes('Charge'));
  paid(row.purse,4);
}
assert.deepEqual(relief.hits.map(row=>row[3]),Array.from({length:relief.hits.length},(_,i)=>36-i));
const collapse=relief.hits.at(-1)[3]===0;
assert.equal(Boolean(relief.fall),collapse);
if(collapse){
  assert.ok(relief.registeredTwo, '门倒后还需要原生剩余门数登记');
  const updated=parse(relief.registeredTwo[1]);
  assert.equal(Number(updated.registered),2);
  assert.deepEqual(gates(updated.portals).filter(([,hp])=>hp>0),[[106,76],[166,100]]);
  assert.ok(Object.keys(relief.saves).some(file=>file.startsWith('remaining-2-')));
  assert.equal(Object.keys(relief.diskRegularPortals).length,2);
  for(const state of Object.values(relief.diskRegularPortals))assert.deepEqual(state,[[106,76],[166,100]]);
}
console.log('起始西外门37，新增西盾',relief.commissionedShields.length,'西旗付款',relief.paidOrders.length,'次，末次实际剩余',relief.hits.at(-1)[3]);
