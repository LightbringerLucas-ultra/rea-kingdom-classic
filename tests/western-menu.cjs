const assert=require('node:assert/strict');
const path=require('node:path');
const Game=require(require.main===module && process.argv[2]?path.resolve(process.argv[2]):'../game.js');
const original=require('./original-western-menu.json');
const frame=1/30, U=40;
const expected={clickmenu0:[3,3],clickmenu1:[3,3],clickmenu2:[0,0],exactmenuframe:[1,1],menuwestnext:[1,1],menuwest08:[1,1],menuwest5:[1,1]};
for(const [name,states] of Object.entries(expected)){
  const sample=original.cases[name];
  assert.deepEqual(sample.captains.map(k=>k.state),states);
  assert.ok(sample.submit.includes('Save and Quit|save=True') && sample.nativeSaveStack.includes('Menu.OnButtonSaveAndQuit()'));
  assert.deepEqual(sample.remaining,[[-198,100],[106,76],[166,100]]);
  if(sample.reload){
    assert.equal(sample.reload.orders,0);
    assert.equal(sample.reload.hits.length>0,states.every(v=>v===3));
    assert.deepEqual(sample.reload.hits.map(h=>h[2]),Array.from({length:sample.reload.hits.length},(_,i)=>99-i));
  }
}
const paused=original.cases.exactmenuframe.freeze;
assert.deepEqual(paused.slice(0,4).map(r=>r[3]),[['Charge','Charge'],['Charge','Charge'],['Stand','Stand'],['GoToWall','GoToWall']]);
assert.equal(new Set(paused.map(r=>r[1])).size,1);
assert.ok(paused.every(r=>r[2]===0));

// Start the controlled model with a western flag, two eligible commanders,
// eight mobile archers and a western inner gate on its last ten hit points.
function beforeGateFalls(Game){
const g=new Game('west-gate-menu');
g.skipTutorial();
const s=g.state,at=x=>g.center+(x+4)*U;
s.sites=[g.camp];g.camp.level=6;
s.people=[];s.shots=[];s.enemies=[];s.animals=[];s.coins=[];s.waves=[];
s.elapsed=100;s.day=14;s.time=.22;s.raidDay=14;s.raidSchedule=[];s.kingdomSafe=true;
const wall=g.site('wall',at(-99.995),3,-1);wall.hp=wall.maxHp=200;
const flag=g.site('standard',at(-100.745),1,-1);
s.wallBorders={...g.readWallEdges(),calculateIn:0,moveIn:0};s.wallBorders.outer[-1]=wall.x;
const gates=new Map();
for(const [x,hp,edge] of [[-240.781,100,true],[-198,100,false],[-146,10,false],[106,76,false],[166,100,false],[189,100,true]]){
  const b=g.site('portal',at(x),1,x<0?-1:1);b.outerSpawner=edge;b.hp=hp;b.maxHp=100;gates.set(x,b);
}
for(const x of [-101,-103])g.person('knight',at(x),-1);
for(let i=0;i<8;i++)g.person('archer',at(-101.3-.2*i),-1);
g.plan();
s.player.x=flag.x;s.player.coins=4;
for(let i=0;i<100 && s.parties.length===0;i++)g.step(frame,{pay:true});
assert.equal(s.parties.length,2);assert.equal(s.player.coins,0);
const near=gates.get(-146),far=gates.get(-198);
let previous;
for(let i=0;i<4000 && near.hp>0;i++){
  if(near.hp<=3)previous=g.save();
  g.step(frame);
}
assert.equal(near.hp,0);assert.equal(far.hp,100);
assert.ok(previous);
return {g,s,near,far,gates,previous};
}
function verifyMenuTiming(){
const {g,s,near,far,gates}=beforeGateFalls(Game);
const saves=[g.saveForMenu()];
for(let i=0;i<3;i++){g.advanceKnightReturnFrame();saves.push(g.saveForMenu());}
for(const [age,raw] of saves.entries()){
  const restored=Game.loadMenuSave(raw);
  const portal=restored.state.sites.find(b=>b.id===far.id);
  assert.equal(restored.state.player.coins,s.player.coins);
  for(let i=0;i<2600 && portal.hp===100;i++)restored.step(frame);
  assert.equal(portal.hp<100,age<2,'菜单中经过 '+age+' 帧');
  for(const x of [-240.781,106,166,189]){
    const b=gates.get(x);
    assert.equal(restored.state.sites.find(p=>p.id===b.id).hp,b.hp);
  }
}
const noWest=JSON.parse(saves[0]);noWest.sites=noWest.sites.filter(b=>b.id!==far.id);
const stranded=Game.loadMenuSave(noWest);
for(let i=0;i<240;i++)stranded.step(frame);
assert.ok(!stranded.state.parties.length);
assert.deepEqual(stranded.state.sites.filter(b=>b.kind==='portal').map(b=>b.hp).sort((a,b)=>a-b),[76,100,100,100]);
console.log('西门菜单回归通过。暂停当帧或下一帧保存时西队读回后实际攻击远门，第2、3帧保存后返墙。');
}
module.exports={beforeGateFalls,verifyMenuTiming};
if(require.main===module)verifyMenuTiming();
