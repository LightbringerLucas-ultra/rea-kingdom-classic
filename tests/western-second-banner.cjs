const assert=require('node:assert/strict');
const native=require('./original-western-second-banner.json');
const menus=require('./original-western-menu.json');
const parse=text=>Object.fromEntries(text.split('|').filter(v=>v.includes('=')).map(v=>{
  const index=v.indexOf('=');return [v.slice(0,index),v.slice(index+1)];
}));
for(const [name,campaign] of Object.entries(native.cases)){
  const source=menus.cases[campaign.sourceMenu];assert.ok(source,name);
  assert.equal(campaign.sourceMenuSHA256,source.saveSHA256);
  const pause=parse(source.pause);
  assert.ok(Number(source.submit.split('|')[1])-Number(pause.frame)>=30);
  assert.deepEqual(source.captains.map(k=>k.state),[1,1]);
  const initial=parse(campaign.load[1]);
  assert.ok(initial.knights.includes('GoToWall'));
  assert.ok(initial.gates.includes('-198.000:100:False'));
  const purse=campaign.payment.map(([,l])=>Number(parse(l).wallet));
  assert.equal(purse.length,5);
  assert.deepEqual(purse,purse.map((_,i)=>purse[0]-i));
  const order=parse(campaign.order[1]);assert.equal(order.event,'AttackOrder');assert.equal(order.x,'-100.745');
  assert.ok(parse(campaign.firstCharge[1]).knights.includes('Charge'));
  assert.ok(campaign.firstCharge[0]>campaign.order[0]);
  const lastHp=campaign.westernOuterHits.at(-1)?.[3]??100;
  assert.deepEqual(campaign.westernOuterHits.map(row=>row[3]),Array.from({length:100-lastHp},(_,i)=>99-i));
  const latest=parse(campaign.latestFront[1]);
  assert.ok(latest.gates.includes('106.000:76:False') && latest.gates.includes('166.000:100:False'));
  console.log(name,purse.join('→'),'西外门',lastHp,'原生受击',campaign.westernOuterHits.length);
}
