const assert=require('node:assert/strict');
const Game=require('../game.js');
const game=new Game('merchant-and-town'),s=game.state;
const site=kind=>s.sites.find(b=>b.kind===kind);
const run=(n,input={})=>{for(let i=0;i<Math.round(n*30);i++)game.step(1/30,input);};
const tender=(b,cost)=>{
  s.player.x=b.x;run(.1);const option=game.interaction();
  assert.equal(option?.entity.id,b.id);assert.equal(option?.cost,cost);
  run(.5+cost*.3,{pay:true});run(.1);
};
assert(!s.people.some(p=>p.role==='merchant'));
run(11);assert(!s.people.some(p=>p.role==='merchant'));
game.skipTutorial();s.player.coins=36;s.coins=[];
tender(game.camp,1);assert.equal(game.camp.level,1);
assert(site('bow').build>0);assert(site('hammer').build>0);
run(3.2);assert.equal(site('bow').build,0);assert.equal(site('hammer').build,0);
assert.deepEqual(game.openShops().map(b=>b.kind).sort(),['bow','hammer']);
// No builders are present. Castle levels activate immediately on the final payment.
game.camp.cooldown=0;tender(game.camp,3);assert.equal(game.camp.level,2);
game.camp.cooldown=0;tender(game.camp,6);assert.equal(game.camp.level,3);
assert(site('scythe').build>0);assert.equal(s.sites.filter(b=>b.kind==='wall' && b.level===1).length,2);
run(4);assert(game.openShops().includes(site('scythe')));
const trader=s.people.find(p=>p.role==='merchant');assert(trader);
const initialId=trader.id;
// Shops at capacity still appear in the original merchant's lottery.
for(const shop of game.openShops())shop.stock=4;
assert.equal((s.player.x=trader.x,game.interaction().kind),'trade');
tender(trader,4);const shop=s.sites.find(b=>b.id===trader.delivery);assert(shop);
// Emulate three purchases while the merchant is en route and observe the unloading sequence.
shop.stock=1;trader.x=shop.x;s.player.x=shop.x+280;
run(.8);assert.equal(shop.stock,1);
run(.3);assert.equal(shop.stock,2);
run(.2);assert.equal(shop.stock,3);
run(.2);assert.equal(shop.stock,4);
run(.7);assert(trader.returning);trader.x=trader.home;run(.2);
assert(!s.people.some(p=>p.id===initialId));run(9);assert(!s.people.some(p=>p.role==='merchant'));
run(1.4);assert(s.people.some(p=>p.role==='merchant' && p.id!==initialId));
// No workers can build a remote structure before reaching it. A tree admits one, a wall two.
// End the trader scenario with its buyers removed. A villager may already have
// collected one of the stocked hammers before this controlled crew arrives.
s.people=s.people.filter(p=>p.role!=='builder' && p.role!=='citizen');
const wall=s.sites.filter(b=>b.kind==='wall' && !b.level && game.groundAt(b.x)!=='forest')
  .sort((a,b)=>Math.abs(a.x-game.center)-Math.abs(b.x-game.center))[0];
assert(wall);s.player.coins=10;tender(wall,1);assert(wall.build>0);
const workers=Array.from({length:4},()=>game.person('builder',wall.x));
for(const p of workers)p.workOffset=0;
game.plan();
assert.equal(workers.filter(p=>p.task===wall.id).length,2);
const snapshot=wall.build;run(.5);assert.equal(wall.build,snapshot);run(.3);
assert(Math.abs(wall.build-(snapshot-1.4))<1e-6);
run(3.2);assert.equal(wall.level,1);
const trees=s.sites.filter(b=>b.kind==='forest' && game.offer(b)).sort((a,b)=>Math.abs(a.x-game.center)-Math.abs(b.x-game.center));
const tree=trees[0];tree.build=tree.totalWork=5.6;
game.plan();assert.equal(workers.filter(p=>p.task===tree.id).length,1);tree.build=0;
const farTree=trees.at(-1);farTree.build=5.6;game.plan();
assert(!workers.some(p=>p.task===farTree.id));farTree.build=0;
// Blessings raise the target durability; workers apply the extra HP on hammer strokes.
s.blessing.builderStatue=60;s.kingdomSafe=true;wall.repairOffered=true;
// Existing walls are repaired half a unit on the inner side, unlike new walls.
for(const b of workers)b.x=wall.x-wall.side*.5*40;
game.plan();assert.equal(wall.maxHp,45);assert.equal(wall.hp,25);
run(.8);assert.equal(wall.hp,33);
const shrine=site('stoneShrine');s.player.coins=10;tender(shrine,7);
assert(!s.stone && shrine.build>0);run(5.3);assert(s.stone && shrine.level);
// The upright chest spills automatically 1.5 units east of the camp, never on a camp upgrade.
s.tax=6;s.player.x=game.center;run(.4);assert.equal(s.tax,6);assert.notEqual(game.interaction()?.kind,'tax');
s.player.x=game.center+60;run(.4);assert.equal(s.tax,0);
const loaded=Game.load(game.save());
assert.equal(loaded.state.merchantSpawn,s.merchantSpawn);
assert.equal(loaded.state.sites.find(b=>b.id===wall.id).level,1);
// Native 1062187 route 3. Camp -4, hammer -8.5, worker -8.809 when
// the first wall at 4.5 was paid. The worker's signed offset was -0.7365239.
const sample=new Game('original-route-8201'),ref=sample.state;
sample.skipTutorial();ref.people=[];ref.coins=[];ref.time=.25;ref.phase='day';sample.camp.level=1;
const firstWall=ref.sites.find(b=>b.kind==='wall' && b.x===sample.center+8.5*40);
const hand=sample.person('builder',sample.center-4.809*40);
hand.workOffset=-.7365239;
ref.player.x=firstWall.x;
sample.pay(sample.interaction(),true);
assert(firstWall.build>0);
let began,firstPoint,finished;
for(let i=1;i<=25*60;i++){
  sample.step(1/60,{});
  if(began===undefined && hand.action==='work')began=i/60;
  if(firstPoint===undefined && firstWall.totalWork-firstWall.build>=.69)firstPoint=i/60;
  if(firstWall.level){finished=i/60;break;}
}
assert(Math.abs((hand.x-sample.center)/40-8.289)<.1);
assert(Math.abs(began-11.304)<.8,'arrival '+began);
assert(Math.abs(firstPoint-11.879)<1,'first hammer '+firstPoint);
assert(Math.abs(finished-18.832)<1.5,'finish '+finished);
console.log('同一工匠起点复测（秒）', {arrived:began,firstPoint,finished});
require('./worker-frames.cjs');
console.log('PASS tutorial merchant gate, auto-built shops, immediate keep upgrades, four-slot inventory, timed delivery/respawn, worker limits and timing, automatic shrine, tax chest, save/load');
