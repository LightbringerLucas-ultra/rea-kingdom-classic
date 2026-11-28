const assert=require('node:assert/strict');
const Game=require('../game.js');
const evidence=require('./original-harvest-clock.json');
const U=40;
for(const scene of evidence.captures){
  const game=new Game('harvest-clock');
  game.skipTutorial();
  const s=game.state, field=game.site('farmField',game.center+35*U,1,1);
  s.people=[];s.coins=[];s.time=.2;
  const when=[],observed=[];
  let frame=0;
  const makeCoin=game.coin.bind(game);
  game.coin=(...args)=>{
    const coin=makeCoin(...args);
    if(Math.abs(coin.x-field.x)<=U){
      when.push(frame);
      observed.push({x:(coin.x-field.x)/U,y:coin.y/U+.875,vx:coin.vx/U,vy:coin.vy/U});
    }
    return coin;
  };
  // Replay only the two draws consumed by the emitter, leaving the world generator independent.
  const drop=game.dropHarvestCoin.bind(game);
  game.dropHarvestCoin=target=>{
    const shot=scene.coins[observed.length], saved=game.random;
    const draws=[shot.vx/3+.5,shot.x/2+.5];
    game.random=()=>draws.shift();
    try{drop(target);assert.equal(draws.length,0);}finally{game.random=saved;}
  };
  for(const expected of scene.strokes){game.tendPlot(field);assert.equal(field.crop,expected);}
  assert.deepEqual(when,[0]);
  let resumed;
  for(frame=1;frame<=scene.hz;frame++){
    game.step(1/scene.hz,{});
    // Game.save() retains unissued coins for exact frame replay.
    if(frame===2)resumed=Game.load(game.save());
    else if(frame>2)resumed.step(1/scene.hz,{});
    if(resumed)assert.equal(resumed.state.coins.filter(c=>c.harvest===field.id).length,when.length);
  }
  assert.deepEqual(when,scene.coins.map(c=>c.frame));
  observed.forEach((coin,i)=>{
    for(const key of ['x','y','vx','vy'])assert(Math.abs(coin[key]-scene.coins[i][key])<1e-7,key);
  });
}
// Pre-fix snapshot with a harvest partially paid should finish issuing exactly the balance.
const old=new Game('pending-harvest');old.skipTutorial();old.state.people=[];
old.state.harvests=[{x:old.center+1600,remaining:2,next:old.state.elapsed+.1,id:90001}];
const migrated=Game.load(old.save());
for(let i=0;i<40;i++)migrated.step(1/60,{});
assert.equal(migrated.state.coins.filter(c=>c.harvest===90001).length,2);
const menu=Game.loadMenuSave(old.save());
for(let i=0;i<40;i++)menu.step(1/60,{});
assert.equal(menu.state.coins.filter(c=>c.harvest===90001).length,0);
const nativeMenu=evidence.menu;
assert(nativeMenu.frames.every(row=>row.coins===2));
assert(nativeMenu.frames.at(-1).scaledTime-nativeMenu.frames[0].scaledTime>3);
// Resume two airborne field coins at their original elevations with an empty horizontal impulse.
const source=new Game('farm-coin-motion');source.skipTutorial();
source.state.coins=[];source.state.people=[];source.state.player.coins=0;
const restoredNative=nativeMenu.physics.samples.filter(r=>r.frame===0);
assert.equal(restoredNative.length,2);
for(const entry of restoredNative){
  const coin=source.coin(source.center+entry.x*U,22,.7,false,(entry.y-.875)*U,96);
  coin.harvest=41;coin.nobodyUntil=.7;
}
const exact=Game.load(source.save());
assert(exact.state.coins.every(c=>c.vx===22 && c.lock===.7));
const loaded=Game.loadMenuSave(source.saveForMenu());
for(const [i,coin] of loaded.state.coins.entries()){
  const entry=restoredNative[i];
  assert(Math.abs((coin.x-source.center)/U-entry.x)<1e-8);
  assert(Math.abs(coin.y/U+.875-entry.y)<1e-8);
  assert.equal(coin.vx,entry.vx);assert.equal(coin.vy,entry.vy);
  assert.equal(entry.pickup,'Anybody');
}
const near=loaded.state.coins[0];
loaded.state.player.x=near.x;loaded.step(1/30,{});
assert.equal(loaded.state.player.coins,1);
console.log('PASS native harvest emissions at 30/50/60 Hz, spawn position, launch velocity and pending snapshots');
