'use strict';
const assert=require('node:assert/strict');
const Game=require('../game.js');
const original=require('./original-forest-grass.json');

const positions=game=>game.state.fauna.grass.map(c=>(c.x-game.center)/40-4).sort((a,b)=>a-b);
const input=(game,frame)=>frame>=270 && game.state.intro?.stage!=='ride'?{move:1}:{};

for(const run of original.runs){
  const game=new Game(run.seed),expected=run.observations;
  assert.deepEqual(positions(game),expected.first.x,'grass initially present on the map');
  let resumed=null;
  for(let frame=0;frame<1455;frame++){
    if(frame===144)resumed=Game.load(game.save());
    game.step(1/30,input(game,frame));
    if(resumed)resumed.step(1/30,input(resumed,frame));
    if(frame===Math.round(expected.frame500.seconds*30)-1){
      assert.deepEqual(positions(game),expected.frame500.x,'grass observed after the first recorded spread');
    }
  }
  assert.deepEqual(positions(game),expected.saving.x,'ordinary first-day menu save');
  assert.equal(resumed.save(),game.save(),'a research snapshot before the forest edge moves resumes exactly');
  const additions=expected.saving.x.filter(x=>!expected.first.x.includes(x));
  assert.deepEqual(additions,run.newGrassStarts.map(r=>r[0]),'native Grass.Start on every newly registered patch');
  assert.deepEqual(expected.first.x.filter(x=>!expected.saving.x.includes(x)),[]);
  console.log('首日林缘草地',run.seed,expected.first.x.length,'→',expected.saving.x.length,'新增位置',additions);
}
