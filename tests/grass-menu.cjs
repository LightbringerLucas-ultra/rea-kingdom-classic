'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const Game=require(path.resolve(process.argv[2]||path.join(__dirname,'..'),'game.js'));
const proof=require('./original-grass-menu.json');
const dt=1/proof.hz;
function shape(positions,x){
  for(let distance=1;distance<7;distance++)
    if(!positions.has(x-distance*.5)||!positions.has(x+distance*.5))return distance;
  return 7;
}
let changedStages=0,changedClocks=0,observedClocks=0;
for(const scene of proof.cases){
  const save=scene.normalSave,live=save.timeline.at(-1);
  assert.equal(live.label,'saving');assert(live.nests.length && live.rabbits.length);
  assert.equal(save.command,'Menu.OnButtonSaveAndQuit');
  assert.equal(Object.values(save.storedGrassKinds).reduce((a,b)=>a+b,0),live.patches);
  assert.equal(save.grassComponentPayloads+save.storedRabbits+save.storedTallGrass,0);
  const positions=new Set(save.patches.map(p=>p[0]));
  for(const boot of scene.cleanBoots){
    assert.equal(boot.timeline[0].label,'first');
    assert.deepEqual(boot.timeline[0].nests,[]);assert.deepEqual(boot.timeline[0].rabbits,[]);
    assert(boot.timeline.some(s=>s.nests.length && !s.rabbits.length));
    assert(boot.timeline.at(-1).rabbits.length>0);
    for(const [i,[x,stage,variant,roll,wake]] of boot.patches.entries()){
      const [oldX,oldStage,,remaining]=save.patches[i];
      assert.equal(x,oldX);
      assert.equal(stage,shape(positions,x));
      assert(variant>=0 && variant<=7 && Number.isInteger(variant));
      changedStages+=Number(stage!==oldStage);
      if(roll!=null && wake!=null){
        observedClocks++;
        assert(wake>=roll*15-.00002 && wake<=roll*15+dt+.00002);
        if(remaining!=null && Math.abs(wake-remaining)>dt)changedClocks++;
      }
    }
  }
  if(scene.cleanBoots.length===2){
    const [a,b]=scene.cleanBoots;
    // Fresh process boot times differ. Sprite indices and non-destroyed instances'
    // samples on the same transform repeat from the same native AUTO.
    assert.deepEqual(a.patches.map(r=>r.slice(0,4)),b.patches.map(r=>r.slice(0,4)));
  }
  // Controlled transfer of the real saved arrangement checks the game's normal
  // menu entry against every stage directly observed at the first restored frame.
  const g=new Game(731615947);g.skipTutorial();
  const s=g.state;
  s.fauna.grass=save.patches.map(([x,stage,variant,remaining])=>({
    x:g.center+(x+4)*40,stage,variant,tall:live.nests.includes(x),
    next:s.elapsed+(remaining??1),colony:'prior',rabbitAge:22,rabbitInterval:25,nextRabbit:3}));
  s.animals=live.rabbits.map(x=>({id:g.id(),kind:'rabbit',hp:1,x:g.center+(x+4)*40}));
  const raw=g.saveForMenu(),exact=Game.load(raw),menu=Game.loadMenuSave(raw);
  assert.deepEqual(exact.state.fauna.grass,s.fauna.grass);
  assert.deepEqual(exact.state.animals,s.animals);
  assert.deepEqual(menu.state.fauna.grass.map(c=>[(c.x-g.center)/40-4,c.stage]),
    scene.cleanBoots[0].patches.map(p=>p.slice(0,2)));
  assert.equal(menu.state.animals.length,0);
  assert(menu.state.fauna.grass.every(c=>!c.tall && c.colony===undefined && c.nextRabbit===undefined));
  const now=menu.state.frameClock??menu.state.elapsed;
  assert(menu.state.fauna.grass.every(c=>c.next>=now && c.next<=now+15));
  assert(menu.state.fauna.grass.some((c,i)=>c.variant!==s.fauna.grass[i].variant));
  assert.deepEqual(Game.loadMenuSave(raw).state.fauna,menu.state.fauna);
}
assert(changedStages>=4 && changedClocks>100 && observedClocks>200);

// Entirely ordinary session, with a live population both before the menu and
// later on the restored road. Compare against an exact mid-frame snapshot too.
const game=new Game(731615947);
for(let i=0;game.state.intro.stage!=='ride';i++)game.step(dt,{move:i>=314?1:0});
for(let i=0;i<1800 && !game.state.animals.some(a=>a.kind==='rabbit');i++)game.step(dt,{});
assert(game.state.animals.some(a=>a.kind==='rabbit'));
assert(game.state.fauna.grass.some(c=>c.tall));
const raw=game.saveForMenu(),loaded=Game.loadMenuSave(raw),exact=Game.load(game.save());
assert.deepEqual(exact.state.fauna,game.state.fauna);
assert.deepEqual(exact.state.animals,game.state.animals);
assert.deepEqual(loaded.state.animals,game.state.animals.filter(a=>a.kind!=='rabbit' && a.kind!=='deer'));
const prior=new Set(game.state.animals.map(a=>a.id));
let firstNest=0,firstRabbit=0;
for(let f=1;f<1400&&!firstRabbit;f++){
  loaded.step(dt,{});
  if(!firstNest && loaded.state.fauna.grass.some(c=>c.tall))firstNest=f;
  const young=loaded.state.animals.find(a=>a.kind==='rabbit');
  if(young){firstRabbit=f;assert(!prior.has(young.id));}
}
assert(firstNest>0 && firstNest<=451);
assert(firstRabbit>=firstNest+Math.floor(24.5*proof.hz)-1);
assert(firstRabbit<=firstNest+Math.ceil(25.5*proof.hz)+1);
const legacy=JSON.parse(raw);delete legacy.fauna;
const oldMenu=Game.loadMenuSave(legacy);
assert(!oldMenu.state.animals.some(a=>a.kind==='rabbit'));
oldMenu.step(dt,{});
assert(Array.isArray(oldMenu.state.fauna.grass));
console.log('原版草地菜单',proof.cases.length,'份存档，'+observedClocks+'个原机首次等待；学习版自然重新成窝、产兔及精确续帧通过');
