const assert=require('node:assert/strict');
const Game=require('../game.js'),ref=require('./original-forest-chop.json');
const U=40,source=ref.cases[1],key=77;
for(const sample of ref.cases){
  assert.deepEqual(sample.hits,[7,6,5,4,3,2,1,0]);
  assert.equal(sample.nativeFieldBefore,'blocked');assert.equal(sample.nativeFieldAfter,'Farmland(Clone)');
  assert(sample.states.some(row=>!row[5]&&!row[3]&&!row[4]));
  assert(sample.states.at(-1)[3]&&sample.states.at(-1)[4]);
}
function setup(snapshot){
  let game,cut,watch,house,mark;
  if(snapshot){
    game=Game.load(snapshot);cut=game.state.sites.find(b=>b.nativeCut);watch=game.state.sites.find(b=>b.nativeWatch);
  }else{
    game=new Game('original-forest-chop');game.skipTutorial();
    const s=game.state;s.sites=[game.camp];game.camp.level=1;s.people=[];s.animals=[];s.player.x=game.center;
    const pos=x=>game.center+x*U;
    for(const x of source.trees){
      const t=game.site('forest',pos(x),1);t.grove=key;
      if(x===source.root){cut=t;t.nativeCut=true;}
      if(x===source.watch){watch=t;t.nativeWatch=true;}
    }
    s.forestFoliage=source.decorations.map(([id,name,left,right,padding,delay])=>({
      nativeId:id,grove:key,left:pos(left),right:pos(right),padding:padding*U,delay
    }));
    game.updateGroveBounds();
    // The original application's callbacks were invoked after eight controlled 0.7-second swings.
    mark=s.elapsed;cut.build=cut.totalWork=8*.7;
    for(let hit=0;hit<8;hit++){
      s.elapsed=mark+(hit+1)*.7;game.advanceForestEdges();
      cut.build-=.7;if(cut.build<.00001)game.complete(cut);
    }
    s.nativeChopStart=s.elapsed;
  }
  const s=game.state, probe=game.center+source.plot*U;
  house={id:-1,x:probe-2.5*U,level:1};
  const read=()=>[!!game.offer(watch),!!game.growPlot(house,1,1),!cut.cleared];
  return {game,s,cut,read};
}
const main=setup(),t0=main.s.elapsed;
assert.deepEqual(main.read(),[false,false,true]);
let resumed,plotOpen=null,treeReady=null;
for(let frame=1;frame<=45*30;frame++){
  const now=t0+frame/30;
  main.s.elapsed=now;main.game.advanceForestEdges();const progress=main.read();
  if(frame<4*30){assert(progress[2]);assert(!progress[0]&&!progress[1]);}
  if(frame===4*30)assert.deepEqual(progress,[false,false,false]);
  if(progress[0] && treeReady===null)treeReady=frame/30;
  if(progress[1] && plotOpen===null)plotOpen=frame/30;
  if(frame===8*30)resumed=setup(main.game.save());
  if(resumed){
    resumed.s.elapsed=now;resumed.game.advanceForestEdges();assert.deepEqual(resumed.read(),progress);
    assert.deepEqual(resumed.s.groves,main.s.groves);
  }
}
assert(plotOpen>4 && plotOpen<=treeReady && treeReady<45);
// Replay using each measured random decoration expiration as a physical input.
// Neither the recorded woodland boundaries nor either final Boolean is assigned to the simulation.
const calibrated=setup();
for(const [after,left,right,canPay,canFarm,alive] of source.transitions){
  const time=calibrated.s.nativeChopStart+after;
  for(const item of calibrated.s.forestFoliage){
    const end=source.removed[item.nativeId];
    item.removeAt=end===undefined?time+1000:calibrated.s.nativeChopStart+end;
  }
  calibrated.game.updateGroveBounds();calibrated.s.elapsed=time;calibrated.game.advanceForestEdges();
  const region=calibrated.s.groves.find(r=>r.key===key);
  assert(Math.abs((region.left-calibrated.game.center)/U-left)<.03);
  assert(Math.abs((region.right-calibrated.game.center)/U-right)<.03);
  assert.deepEqual(calibrated.read(),[canPay,canFarm,alive]);
}
console.log('通过八锤、锤落后4秒、背景逐批退场、两种可用时刻及中途读档。独立随机的田/树开放秒数',plotOpen,treeReady);
