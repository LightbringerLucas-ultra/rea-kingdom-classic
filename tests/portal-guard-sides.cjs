'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const Game=require(require.main===module&&process.argv[2]?path.resolve(process.argv[2],'game.js'):'../game.js');
const data=require('./original-portal-guard-sides.json');
const number=side=>side==='Left'?-1:1;
function replay(sample,opposite){
  const g=new Game('gate-side-'+sample.branch),s=g.state;
  g.skipTutorial();s.people=[];s.kingdomSafe=true;
  const gate=s.sites.find(b=>b.kind==='portal'&&!b.outerSpawner&&b.level);
  const rows=sample.archers.map(native=>{
    const p=g.person('archer',g.center+native.x*40,number(native.side));
    if(!native.free)p.knightId=90000+p.id;
    if(opposite&&native.free)p.side=-number(native.after);
    return {native,p};
  });
  g.destroyPortal(gate);
  assert.equal(s.kingdomSafe,false);
  assert(gate.collapsePending);
  for(const {p,native} of rows)assert.equal(p.side,number(native.after),'门倒下时驻防方向应重新分配');
}
assert(data.cases.length>0);
assert(data.cases.some(sample=>sample.archers.some(p=>p.free&&p.side!==p.after)),
  '至少一个原机样本必须含真实转向的地面弓手');
for(const sample of data.cases){
  assert.equal(sample.order[2],'DistributeFreeArchers-before');
  replay(sample,false);replay(sample,true);
}
console.log('复验 '+data.cases.length+' 次原机倒门时的弓手调度，已入队人员的方向保持原值。');
