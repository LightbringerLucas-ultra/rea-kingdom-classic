'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const Game=require('../game.js'),{MapRandom}=require('../layout.js');
const {build}=require('./forest-grass-menu/project-save.cjs');
const {restorationPlan}=require('./forest-grass-menu/storage-plan.cjs');
const {restoringGrass}=require('./forest-grass-menu/menu-random.cjs');
const sealed=require('./forest-grass-menu/blind-prediction--94728.json');
const observed=require('./forest-grass-menu/original-cold-starts.json');
const digest=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const cache=new Map();
function fromNewGame(seed){
  if(cache.has(seed))return cache.get(seed);
  const game=new Game(seed);
  for(let frame=0;frame<1455;frame++){
    game.step(1/30,frame>=270 && game.state.intro?.stage!=='ride'?{move:1}:{});
  }
  const slot=build(game);
  cache.set(seed,slot);
  return slot;
}
for(const original of observed.runs){
  const slot=fromNewGame(original.seed),plan=restorationPlan(slot);
  assert.equal(slot.length,original.registered);
  if(original.seed===sealed.map){
    assert.equal(slot.length,sealed.registryCount);
    assert.equal(digest(slot.map(o=>o.name)),sealed.orderKinds);
    assert.deepEqual(slot.filter(o=>o.name==='Grass').map(o=>o.x),sealed.grass);
    assert.equal(plan.forestStarts,sealed.forests);
    assert.deepEqual(plan.extraGrass.map(o=>o.x),sealed.extraAtLoad);
    assert.equal(plan.disabled.size,sealed.disabled);
  }
  // The native process's observed Load entry is a supplied condition in this test.
  const random=new MapRandom(original.epoch);
  for(let i=0;i<original.drawAtLoad;i++)random.next();
  assert.equal(random.words[0],original.firstWord);
  const {variants,delays}=restoringGrass(random,slot,plan);
  const xByUID=new Map([...slot,...plan.extraGrass].map(o=>[o.uid,o.x]));
  const predicted=[...variants].map(([uid,v])=>[xByUID.get(uid),v,delays.get(uid)]).sort((a,b)=>a[0]-b[0]);
  assert.equal(delays.size,predicted.length);
  assert.deepEqual(predicted,original.grass);
  console.log('给定原机读档入口状态',original.seed,original.drawAtLoad,'外观和首次等待吻合',predicted.length);
}
