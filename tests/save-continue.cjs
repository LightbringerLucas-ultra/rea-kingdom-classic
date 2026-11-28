const assert=require('node:assert/strict');
const Game=require('../game.js');
const original=require('./original-save-continue.json');
const first=original.saved,restored=original.immediatelyLoaded;
for(const key of ['day','hour','x','wallet','castle','archers','workers','peasants','walls','safe','crowned','chest']){
  assert.deepEqual(restored[key],first[key],key);
}
assert.equal(original.archiveSha256,original.autoAfterContinue.sha256);
assert.equal(original.archiveBytes,original.autoAfterContinue.bytes);
assert(original.nativeChestOpenedDuringRide && original.continuedMotion.displacement>4);
const game=new Game('native-save-continue');
game.skipTutorial();
const s=game.state;
const worldX=x=>game.center+(x-original.nativeCampWorldX)*40;
game.camp.level=Number(first.castle.replace('Castle',''));
s.day=first.day+1;s.time=(first.hour-5)/24;s.tax=first.chest;s.kingdomSafe=first.safe;
s.people=[];s.coins=[];
s.player.coins=first.wallet;s.player.crowned=first.crowned;s.player.x=worldX(first.x);
for (const descriptor of first.walls){
  const [,level,x]=/^Wall(\d+)\(Clone\)@(-?[\d.]+)$/.exec(descriptor);
  const wall=s.sites.find(w=>w.kind==='wall' && Math.abs(w.x-worldX(Number(x)))<.01);
  assert(wall);wall.level=Number(level)-1;game.complete(wall);
}
for(const [role,count] of [['archer',first.archers],['builder',first.workers],['citizen',first.peasants]]){
  for(let i=0;i<count;i++)game.person(role,game.center);
}
const raw=game.save();
const fresh=Game.load(raw),loaded=fresh.state;
assert.equal(loaded.day,s.day);assert.equal(loaded.time,s.time);
assert.equal(loaded.player.x,s.player.x);assert.equal(loaded.player.coins,s.player.coins);
assert.equal(loaded.tax,first.chest);assert.equal(fresh.camp.level,game.camp.level);
assert.equal(loaded.people.length,s.people.length);
assert.equal(loaded.sites.filter(w=>w.kind==='wall' && w.level===1).length,first.walls.length);
let ridingSeconds=0;
// The original observer held the direction until it saw a four-unit crossing.
// Its 2.314 s is a measured result, not an instruction to round off early.
while(Math.abs(loaded.player.x-s.player.x)<4*40 && ridingSeconds<18){
  fresh.step(1/30,{move:original.startOfRide.direction});
  ridingSeconds+=1/30;
}
assert(loaded.player.x>s.player.x+4*40);
const travel=(loaded.player.x-s.player.x)/40;
assert(Math.abs(travel-original.continuedMotion.displacement)<.065);
assert(Math.abs(ridingSeconds-original.continuedMotion.travelSeconds)<.067);
assert.equal(loaded.tax,original.afterRiding.chest);
assert(loaded.time>s.time && loaded.player.crowned);
assert.equal(Game.load(raw).state.player.x,s.player.x,'loading and riding leaves the original snapshot reusable');
console.log('通过原版两次独立启动的存档、继续骑行及晨税箱状态对照。');
