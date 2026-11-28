'use strict';
const assert=require('node:assert/strict');
const Game=require('../game.js');
const {beforeGateFalls}=require('./western-menu.cjs');
const original=require('./original-western-second-banner.json');
const native=original.cases.returncoin;
const purse=native.payment.map(([,row])=>Number(row.match(/\|wallet=(\d+)/)[1]));
const {g,far}=beforeGateFalls(Game);
for(let i=0;i<30;i++)g.advanceKnightReturnFrame();
const saved=JSON.parse(g.saveForMenu());
assert(!saved.menuChargingKnights);
// Set the starting purse to the four coins observed before the second order.
saved.player.coins=purse[0];
const game=Game.loadMenuSave(saved),s=game.state;
const flag=s.sites.find(b=>b.kind==='standard' && b.side===-1);
const gate=s.sites.find(p=>p.id===far.id),frame=1/30;
let frames=0;
while(game.rallyLeaders(flag).length<2 && frames++<5600)game.step(frame,{});
assert.equal(game.interaction()?.kind,'standard');
assert.equal(game.rallyLeaders(flag).length,2);
assert.equal(gate.hp,100);
const payments=[s.player.coins];
const assigned=()=>s.parties.filter(p=>p.portal===gate.id);
for(let i=0;i<120 && assigned().length<2;i++){
  game.step(frame,{pay:true});
  if(s.player.coins!==payments.at(-1))payments.push(s.player.coins);
}
assert.deepEqual(payments,purse);
assert.equal(assigned().length,2);
for(let i=0;i<4000 && gate.hp===100;i++)game.step(frame,{});
assert(gate.hp<100);
for(let i=0;i<6000 && (gate.hp>0 || s.destroyed<2);i++)game.step(frame,{});
assert.equal(gate.hp,0);
assert.equal(s.destroyed,2);
assert.deepEqual(s.sites.filter(b=>b.kind==='portal' && !b.outerSpawner && b.side===1).map(b=>b.hp),[76,100]);
console.log('西队返墙后另投四币',payments,'西外门从满耐久被拆除，剩余两座东门为76、100。');
