const assert = require('node:assert/strict');
const Game = require('../game.js');
const native = require('./original-western-shields.json');
const sides = text => text.split(',').map(row=>row.split(':'));
const locate = (g, x) => g.center + (Number(x)+4) * 40;
const westKnights = g => g.state.people.filter(p=>p.role==='knight' && p.side===-1);
const westShops = g => g.state.sites.filter(site=>site.kind==='shield' && site.side===-1);
const nearShop = (g, x) => westShops(g).find(site=>Math.abs(site.x-locate(g,x))<.02);
const fresh = seed => { const g=new Game(seed);g.skipTutorial();return g; };

assert.deepEqual(native.chain.map(row=>[row.from,row.to]),[['by','ca'],['ca','cb'],['cb','cc'],['cc','cf'],['cf','cg']]);
assert.equal(native.chain[0].sha256,'1fbd7b4717ad7690222ffeec8d76de01f619b19e47ce39decf08643a0a7df203');
assert(Number(native.westernFront.playerX)>100 && Number(native.westRoadReload.playerX)<-22);
assert.equal(native.westernFront.site,'Wall0(Clone)@-99.995:1:True');
assert.match(native.westernFront.knights,/^Right:.*:0$/);assert.equal(native.westRoadReload.knights,'');
assert.equal(native.westRoadReload.flags,'');
assert.deepEqual(native.waves.map(r=>[r.x,r.roster]),Array(2).fill(['-146.000','ToughTroll:6,TrollWeak:19']));
assert.deepEqual(sides(native.firstKnightReload.shops),[['-5.375','False','Taken'],['-5.906','False','Available']]);
assert.equal(native.firstKnightReload.shields,'-5.906:False');
assert.deepEqual(native.pairedReload.shops,native.bothTaken.shops);
assert(sides(native.pairedReload.knights).length===2 && sides(native.pairedReload.knights).every(row=>row[2]==='0'));
assert(sides(native.pairedFront.knights).every(row=>row[0]==='Left' && row[3]==='0'));
assert.equal(native.pairedFront.flags,'');

const game=fresh('native-west-court');
const s=game.state;
game.camp.level=6;s.people=[];s.enemies=[];s.animals=[];s.coins=[];
s.sites=s.sites.filter(site=>site===game.camp || site.kind==='shield');
s.day=21;s.time=.28;s.raidDay=s.day;s.raidSchedule=[];
for(const row of sides(native.westernFront.shields))assert.equal(game.offer(nearShop(game,row[0])).cost,Number(row[1]));
function buy(g, nativeX) {
  const shop=nearShop(g,nativeX);assert.equal(g.offer(shop).cost,6);
  g.state.player.coins=6;g.state.player.x=shop.x;
  g.step(1/30,{pay:false});
  for(let i=0;i<120 && !shop.stock;i++)g.step(1/30,{pay:true});
  assert.equal(g.state.player.coins,0);assert.equal(shop.stock,1);assert.equal(g.offer(shop),null);
}
buy(game,native.firstPaid.x);
const continued=Game.load(game.save());
for(const [x,,canPay] of sides(native.firstPaidReload.shields)){
  assert.equal(Boolean(continued.offer(nearShop(continued,x))),canPay==='True');
}
buy(continued,native.secondPaid.x);
function take(g, x, expected) {
  const shop=nearShop(g,x);
  g.person('citizen',shop.x,-1);
  for(let i=0;i<120 && westKnights(g).length<expected;i++)g.step(1/30);
  assert.equal(westKnights(g).length,expected);
  assert.equal(shop.stock,0);assert(westKnights(g).some(p=>p.shieldId===shop.id));
}
take(continued,native.secondPaid.x,1);
const equipped=Game.load(continued.save());
assert.equal(nearShop(equipped,native.firstPaid.x).stock,1);
take(equipped,native.firstPaid.x,2);
const reloaded=Game.load(equipped.save());
assert.equal(westKnights(reloaded).length,2);
assert(westShops(reloaded).every(shop=>shop.stock===0 && reloaded.offer(shop)===null));
for (const knight of westKnights(reloaded)) assert(!reloaded.state.people.some(p=>p.knightId===knight.id));

const waves=fresh('last-western-portals');const ws=waves.state;
ws.sites=[waves.camp];ws.waves=[];
for(const [x,hp,outer] of sides(native.westernFront.gates)) {
  const site=waves.site('portal',locate(waves,x),1,Math.sign(Number(x)+4));site.outerSpawner=outer==='True';site.hp=site.maxHp=Number(hp);
}
for(const [i,side] of [-1,1].entries()) {
  const observed=native.waves[i];waves.queueClassicWave('regular',Number(observed.day),side);
  assert.equal(ws.waves.length,1);const wave=ws.waves[0];assert.equal(wave.x,locate(waves,observed.x));
  const batch=wave.batches.at(-1);assert.equal(batch.group.tough,6);assert.equal(batch.group.greed,19);
}
assert.equal(ws.waves[0].count,50);
console.log('通过西侧双盾购买、两名骑士领盾和重载，以及两路夜袭在同一西门排队。');
