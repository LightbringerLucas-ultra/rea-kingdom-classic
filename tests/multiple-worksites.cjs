const assert=require('node:assert/strict');
const Game=require('../game.js');
const reference=require('./original-multiple-worksites.json');
const unit=40;

function scene(GameClass=Game){
  const game=new GameClass('native-worksites');
  game.skipTutorial();game.camp.level=1;
  game.state.sites=[game.camp];game.state.people=[];game.state.waves=[];
  game.state.enemies=[];game.state.time=.25;
  return game;
}
function replayAssignments(game,cases){
  let differences=0;
  for(const sample of cases){
    const s=game.state;
    s.sites=[game.camp];s.people=[];
    delete s.workRegister;delete s.builderRegister;
    const plots=sample.sites.map(([x,capacity])=>{
      const site=game.site(capacity===1?'forest':'tower',game.center+x*unit,0);
      site.build=7;return site;
    });
    const crew=sample.workers.map(x=>game.person('builder',game.center+x*unit));
    const plan=game.assignBuilders(true);
    const actual=crew.map(p=>plan.has(p.id)?plots.indexOf(plan.get(p.id)):null);
    if(JSON.stringify(actual)!==JSON.stringify(sample.assigned))differences++;
  }
  return differences;
}
assert.equal(replayAssignments(scene(),reference.cases),0);
// On the map the tower is listed first; in the observed game the wall is
// ordered first. Register workers before both orders, as in the native scene.
{
  const game=scene(), origin=game.center;
  const tower=game.site('tower',origin+5*unit,0,1);
  const wall=game.site('wall',origin,0,1);
  const first=game.person('builder',origin+2*unit),second=game.person('builder',origin+2*unit);
  first.workOffset=-.75;second.workOffset=.75;
  const pay=(b,cost)=>{for(let i=0;i<cost;i++)game.pay({kind:b.kind,entity:b,cost},true);};
  pay(wall,1);
  assert.deepEqual([first.task,second.task],[wall.id,wall.id]);
  pay(tower,3);
  assert.deepEqual(reference.events.find(e=>e.phase==='equal-workers').workers,['B/-','A/-']);
  assert.deepEqual([first.task,second.task],[tower.id,wall.id]);
  const restored=Game.load(game.save());
  assert.deepEqual(restored.state.workRegister.ids,[wall.id,tower.id]);
  const finishes=[];
  for(let i=0;i<1500 && finishes.length<2;i++){
    game.step(1/60);
    for(const b of [wall,tower])if(b.level && !finishes.includes(b.kind))finishes.push(b.kind);
  }
  assert.deepEqual(finishes,['wall','tower']);
  assert.deepEqual(reference.events.at(-1).points,[10,10]);
  assert.deepEqual(reference.events.at(-2).workers,['-/-','B/-']);
  assert.equal(second.task,tower.id);
  assert.equal(second.workStage,'walking');
  const finishX=second.x;
  for(let i=0;i<600 && second.task===tower.id;i++)game.step(1/60);
  assert(second.x>finishX+unit);
  assert.notEqual(second.task,tower.id);
  assert.deepEqual(reference.events.at(-1).workers,['-/-','-/-']);
  const newer=game.site('tower',origin+2*unit,0,1);
  pay(newer,3);
  assert.equal(game.state.workRegister.ids.indexOf(newer.id),1,'last freed slot is reused');
}
const farmReference=require('./original-field-orders.json');
{
  const g=scene(),plot=g.site('farmField',g.center,1);
  const incumbent=g.person('farmer',g.center+8*unit);
  g.assignFarmers();assert.equal(incumbent.plotId,plot.id);
  const newcomer=g.person('farmer',g.center+unit);
  const retaining=()=>[incumbent,newcomer].map(p=>p.plotId===plot.id);
  assert.deepEqual(retaining(),farmReference.before);
  g.assignFarmers();assert.deepEqual(retaining(),farmReference.after);
  const continued=Game.load(g.save());continued.assignFarmers();
  assert(continued.state.people.filter(p=>p.role==='farmer').every(p=>p.plotId===plot.id));
}
for(const [i,distance] of farmReference.distances.entries()){
  const g=scene(),farmer=g.person('farmer',g.center);
  const nativeDistance=farmReference.costs[i]-(farmReference.harvestAt-farmReference.crop);
  // Both fields have the same integer cost. The first column wins a tie.
  const first=g.site('farmField',g.center+distance*unit,1);
  const second=g.site('farmField',g.center-nativeDistance*unit,1);
  first.crop=second.crop=farmReference.crop;
  g.assignFarmers();assert.equal(farmer.plotId,first.id);
}
console.log('通过：519 组原版工单与双工地实机顺序，含等距、缺岗、改派和先后完工。');
