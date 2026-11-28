const assert = require('node:assert/strict');
const path = require('node:path');
const Game = require(process.argv[2] ? path.resolve(process.argv[2]) : '../game.js');
const evidence = require('./original-western-sortie.json');
const native = evidence.firstAttack;
const row = ([, text]) => Object.fromEntries(text.split('|').filter(v=>v.includes('=')).map(v=>{
  const i=v.indexOf('='); return [v.slice(0,i),v.slice(i+1)];
}));
const read = (group, event) => native.rows[group].map(row).find(record=>record.event===event);
const teams = army => army.knights.split(',').map(member=>{
  const [x, action, size, side]=member.split(':');return {x:Number(x),action,size:Number(size),side};
});
const before=teams(read('before','army-detail')), march=teams(read('charged','army-detail'));
assert.deepEqual(before.map(p=>p.size).sort(),[3,4]);
assert.ok(before.every(p=>p.side==='Left' && p.action==='Assemble'));
assert.deepEqual(march.map(p=>p.size).sort(),[3,4]);
assert.ok(march.every(p=>p.side==='Left' && p.action==='Charge' && p.x < -100.745));
const paid=read('payment','PurchaseCompleted'),order=read('payment','AttackOrder');
assert.equal(paid.x,order.x);assert.equal(paid.scaled,order.scaled);
assert.deepEqual(native.rows.purse.map(v=>Number(row(v).wallet)),[12,11,10,9,8]);
assert.deepEqual(native.westNearGateHits.map(hit=>hit[3]),Array.from({length:45},(_,i)=>99-i));
const positions=read('before','western-front'), roster=read('before','escort-detail');
const clock=read('before','survey');
const g=new Game('western-order-native');g.skipTutorial();
const s=g.state,U=native.unitsPerNative;
const at=x=>g.center+(Number(x)-native.mapCampX)*U;
const xFlag=Number(order.x);
assert.equal(positions.flags,'-100.745:4:True');
const funded=read('outpostPaid','PurchaseCompleted');
assert.equal(funded.item,'Wall0(Clone)');assert.equal(Number(funded.x),-99.995);
assert.equal(read('outpostBanner','western-front').flags,'-100.745:4:False');
s.sites=[g.camp];g.camp.level=6;
s.people=[];s.enemies=[];s.animals=[];s.coins=[];s.shots=[];s.waves=[];
s.elapsed=100;s.time=(Number(order.hour)-5)/24;s.day=Number(order.day);s.raidDay=s.day;s.raidSchedule=[];s.kingdomSafe=true;
for(const value of clock.walls.split(',')){
  const [,level,x]=value.match(/^Wall(\d+)\(Clone\)@(-?[\d.]+)$/);
  const b=g.site('wall',at(x),Number(level));b.hp=b.maxHp=200;
}
const flag=g.site('standard',at(xFlag),1,-1);
// The native survey lists the payable flag and the intact walls separately.
// Reconstruct that registered flag directly from its actual position.
s.wallBorders={...g.readWallEdges(),calculateIn:0,moveIn:0};
s.wallBorders.outer[-1]=flag.x+.75*U;
const portals=positions.gates.split(',').map(v=>{
  const [x,hp,outer]=v.split(':');
  const b=g.site('portal',at(x),1,Number(x)<native.mapCampX?-1:1);
  b.hp=Number(hp);b.maxHp=100;b.outerSpawner=outer==='True';return {x:Number(x),b};
});
const near=portals.find(p=>p.x===-146).b,far=portals.find(p=>p.x===-198).b;
const leaders=before.slice().sort((a,b)=>b.size-a.size).map(p=>({p,unit:g.person('knight',at(p.x),-1)}));
for(const actual of roster.archers.split(',')){
  const [x,action]=actual.split(':'),side=Number(x)<native.mapCampX?-1:1;
  const a=g.person('archer',at(x),side);
  if(action==='GoToTower')a.station=g.site('tower',at(x),1,side).id;
}
g.plan();
for(const {p,unit} of leaders)assert.equal(s.people.filter(a=>a.knightId===unit.id).length,p.size);
s.player.coins=12;s.player.x=flag.x;
assert.equal(g.offer(flag).cost,4);
const purse=[12];
for(let f=0;f<90 && !s.parties.length;f++){
  g.step(1/30,{pay:true});
  if(purse.at(-1)!==s.player.coins){purse.push(s.player.coins);assert.equal(s.parties.length,0);}
}
assert.deepEqual(purse,[12,11,10,9,8]);
assert.equal(s.parties.length,2);assert.ok(s.parties.every(p=>p.side===-1 && p.portal===near.id));
for(const {p,unit} of leaders)assert.equal(s.people.filter(a=>a.role==='archer' && a.party===unit.party).length,p.size);
const reload=Game.load(g.save());
const start=leaders.map(l=>l.unit.x);
let frames=0;
while(near.hp===100 && frames<4500){
  g.step(1/30);
  reload.step(1/30);
  frames++;
}
assert.ok(near.hp<100,'两队应通过正常移动和射击命中西门');
assert.ok(leaders.every(({unit},i)=>unit.x<start[i]));
assert.equal(far.hp,100);
const loadedNear=reload.state.sites.find(b=>b.id===near.id);
assert.equal(loadedNear.hp,near.hp);assert.equal(reload.state.sites.find(b=>b.id===far.id).hp,100);
const branch=evidence.earlierDeparture;
const ordinary=field=>field.split(',').map(g=>g.split(':')).filter(g=>g[2]==='False').map(([x,hp])=>[Number(x),Number(hp)]).sort((a,b)=>a[0]-b[0]);
assert.deepEqual(ordinary(row(branch.rows.load[0]).gates),[[-198,100],[-146,100],[106,76],[166,100]]);
assert.deepEqual(branch.westNearGateHits.map(hit=>hit[3]),Array.from({length:100},(_,i)=>99-i));
const fell=row(branch.rows.fall[0]);
assert.equal(fell.event,'GateFell');assert.equal(Number(fell.x),-146);assert.equal(Number(fell.hp),0);
const counted=row(branch.rows.registered[0]);
assert.equal(Number(counted.registered),3);
assert.deepEqual(ordinary(counted.portals),[[-198,100],[-146,0],[106,76],[166,100]]);
for (let extra=0;near.hp>0 && extra<6000;extra++)g.step(1/30);
assert.equal(near.hp,0);assert.equal(far.hp,100);
assert.equal(g.state.sites.filter(p=>p.kind==='portal' && !p.outerSpawner && p.level).length,3);
console.log(`西征通过。两队各3、4弓，学习版实际投4币，于第${frames}帧命中西门并持续攻破近门。远门100，原版与学习版各余三座常规门。`);
