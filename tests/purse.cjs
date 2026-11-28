const assert=require('node:assert/strict');
const Game=require('../game.js');
const update=require('../purse.js');
const native=require('./original-purse-sample.json');
const game=new Game('native-one-coin');
game.state.player.coins=1;
// Drive the recorded original drop through the normal purse update.
const [, ,entryX,,angle]=native.firstCoin[0];
const upper=Math.round((entryX/.4+.5)*0x1000000);
game.random=()=>(upper*256+Math.ceil((angle+30)*256/60))/0x100000000;
const samples=new Map(native.firstCoin.map(row=>[row[0],row]));
let maxFlying=0,maxAfterContact=0;
for(let frame=0;frame<=50;frame++){
  game.updatePurse(frame?native.fixedDelta:0);
  if(!samples.has(frame))continue;
  const c=game.state.purse.stack[0];
  const [,,x,y,deg]=samples.get(frame);
  const distance=Math.hypot(x-c.x,y-c.y);
  if(frame<=31)maxFlying=Math.max(maxFlying,distance);
  else maxAfterContact=Math.max(maxAfterContact,distance);
  const angularError=Math.abs(((c.angle*180/Math.PI-deg+540)%360)-180);
  assert(angularError<(frame<=31?.001:1),'rotation at frame '+frame);
}
assert(maxFlying<.00002 && maxAfterContact<.003);

const many=new Game('busy-coins');
many.state.coins=[];
many.state.player.coins=72;
for(let i=0;i<60;i++)many.updatePurse(1/30);
const loaded=Game.load(many.save());
for(const g of [many,loaded]){
  for(let i=0;i<600;i++){
    if(i===58)g.state.player.coins-=4;
    if(i===202)g.state.player.coins+=9;
    g.updatePurse(1/30);
  }
}
assert.deepEqual(many.state.purse,loaded.state.purse);
assert.deepEqual(many.state.coins,loaded.state.coins);
assert(many.state.history.flags.overflow);
assert.equal(many.state.player.coins+many.state.coins.length,77);
assert(many.state.purse.still && many.state.purse.events.length===0);
const old=new Game('older-save');
old.state.player.coins=2;
old.state.purse={stack:[{x:0,y:-.48,front:true},{x:.14,y:-.43,front:true}],timer:0};
const imported=Game.load(old.save());
imported.updatePurse(1/30);assert.equal(imported.state.purse.stack.length,2);
imported.state.player.coins++;imported.updatePurse(1/30);
assert(imported.state.purse.stack[2].y>.98);

const view={},s={elapsed:0,player:{coins:1},purse:{lastDeposit:0}};
const hud=(t,selected=null)=>{s.elapsed=t;return update.display(view,s,selected);};
hud(0);assert(hud(.075).closed>.99);assert(hud(.11).coins);assert(hud(.45).closed<.4);
assert.equal(hud(.62).closed,0);hud(2.16);
assert(hud(2.31).closed>.7);assert(!hud(2.47).coins);
assert.equal(hud(2.88).back,0);
hud(3,{entity:{id:1}});hud(3.7,{entity:{id:1}});
assert.equal(hud(4).closed,0);assert.equal(hud(6.95).closed,0);assert(hud(7.17).closed>0);
console.log('通过：原版钱袋前 50 个物理步抽样、触底回弹、溢币守恒、堆叠中途续档、旧钱袋迁移和开合时序。');
