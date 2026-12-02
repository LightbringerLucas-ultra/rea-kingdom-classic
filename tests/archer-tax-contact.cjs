'use strict';
const assert=require('node:assert/strict');
const Game=require('../game.js');
const proof=require('./original-archer-tax-contact.json');
const g=new Game('archer-tax-contact'),s=g.state;
const p=g.person('archer',g.center,1);
p.held=5;
const samples=proof.rows.filter(line=>line.startsWith('tax-contact|'));
assert.equal(samples.length,38);
for(const sample of samples){
  const [,gap,facing,actualGap,,offered,balance,running,,touching]=sample.split('|');
  assert.equal(offered,touching);
  assert.equal(Number(balance),5);
  assert.equal(running,'False');
  p.taxOffer=null;s.player.x=p.x+Number(actualGap)*40;s.player.dir=Number(facing);
  g.offerResidentTaxes(p);
  assert.equal(Boolean(p.taxOffer),offered==='True',facing+' / '+gap);
}
s.player.x=p.x;s.player.running=true;p.taxOffer=null;
g.offerResidentTaxes(p);
assert.equal(p.taxOffer,null);
console.log('通过38组原机国王朝向和弓手交税接触距离。');
