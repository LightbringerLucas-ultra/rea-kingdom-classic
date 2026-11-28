const assert=require('node:assert/strict');
const Game=require('../game.js'),ref=require('./original-returning-wallet.json');
const game=new Game(ref.build);game.skipTutorial();
const state=game.state,toWorld=x=>game.center+(x+4)*40;
state.coins=[];state.people=[];state.enemies=[];state.waves=[];state.animals=[];state.sites=[game.camp];
state.player.x=toWorld(ref.rider.x);state.player.dir=ref.rider.scaleX;state.player.coins=ref.rider.coins;
for(const [slot,x,y] of ref.coins)game.coin(toWorld(x),0,0,false,(y-ref.rider.y)*40,0,slot);
const save=game.save();
for(const journey of [game,Game.load(save)]){
 const s=journey.state;assert.equal(s.player.coins,4);assert.equal(s.coins.length,6);
 const changes=[];
 for(let frame=0;frame<120;frame++){
   const before=s.coins.filter(c=>!c.taken).map(c=>c.poolSlot);
   journey.step(1/30,{});
   const after=s.coins.filter(c=>!c.taken).map(c=>c.poolSlot);
   const slots=before.filter(slot=>!after.includes(slot));
   if(slots.length)changes.push(slots);
 }
 assert.deepEqual(changes,[ref.receipts]);
 assert.equal(s.player.coins,ref.walletAfter);
 assert.deepEqual(s.coins.filter(c=>!c.taken).map(c=>c.poolSlot),[3,7,8]);
}
console.log('读档后钱包恢复4币，同一帧拾取场景中的P4、P5、P6后为7币，另三枚留在地上。');
