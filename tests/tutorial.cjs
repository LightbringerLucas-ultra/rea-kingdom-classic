// A complete first visit, driven solely by the same inputs as the browser.
const assert=require('node:assert/strict');
const Game=require('../game.js');
const g=new Game('first-visit'),s=g.state,p=s.player;
const advance=(n,input={})=>{for(let i=0;i<Math.round(n*30);i++)g.step(1/30,input);};
function rideTo(x){
  for(let i=0;i<9000 && Math.abs(p.x-x)>2;i++)g.step(1/30,{move:Math.sign(x-p.x)});
  assert(Math.abs(p.x-x)<=2,'unreachable '+x);
  advance(.15);
}
function buy(site) {
  rideTo(site.x);
  const o=g.interaction();
  assert.equal(o?.entity,site,site.kind+' should be payable');
  advance(.6+o.cost*.3,{pay:true});advance(.15);
}
const site=kind=>s.sites.find(b=>b.kind===kind);
const until=(predicate,n)=>{for(let i=0;i<n*30 && !predicate();i++)g.step(1/30);assert(predicate());};
const spawn=p.x;
advance(5,{move:1});
assert.equal(p.x,spawn);assert.equal(s.time,-1/24);assert.equal(s.raidDay,undefined);
advance(3,{move:1});assert(p.x>spawn);
assert(!s.intro.clockStarted);
rideTo(g.camp.x);assert(s.intro.clockStarted);assert.equal(p.coins,10);
advance(.07,{pay:true});advance(.1);assert.equal(p.coins,10);
buy(g.camp);assert.equal(s.tutorial.step,1);
assert(!g.tutorialOffer(site('bow')) && !g.tutorialOffer(site('hammer')));
for(let i=0;i<2;i++){
  const v=s.people.filter(a=>a.role==='vagrant').sort((a,b)=>Math.abs(a.x-g.center)-Math.abs(b.x-g.center))[0];
  rideTo(v.x);advance(.07,{pay:true});advance(.6);
  // Either nearby settler can reach the offered coin while the rider stops.
  assert.equal(s.people.filter(person=>person.settler && person.role==='citizen').length,i+1);
}
assert.equal(s.tutorial.step,2);
buy(site('bow'));assert(!g.tutorialOffer(site('bow')));until(()=>s.tutorial.step===4,35);
buy(site('hammer'));until(()=>s.tutorial.step===6,45);
const wall=s.sites.filter(a=>a.kind==='wall' && g.offer(a)?.cost===1).sort((a,b)=>Math.abs(a.x-g.center)-Math.abs(b.x-g.center))[0];
buy(wall);assert.equal(s.tutorial.step,7);assert(g.tutorialOffer(site('hammer')));
until(()=>wall.level>0,60);
assert.equal(s.tutorial.step,7);assert.match(g.lesson(),/等工匠/);
const atLastHammer=Game.load(g.save());
assert.equal(atLastHammer.state.tutorial.step,7);assert.equal(atLastHammer.lesson(),g.lesson());
// A render frame shorter than the 30 Hz gameplay tick still publishes the prompt.
for(const view of [g,atLastHammer]){
  view.step(1/240);
  assert.equal(view.state.tutorial.step,8);assert.match(view.lesson(),/疾驰/);
}
advance(.2,{move:1,run:true});assert.equal(s.tutorial.step,9);
const loaded=Game.load(g.save());
assert(!s.tutorialDone);advance(15.2);for(let i=0;i<456;i++)loaded.step(1/30);
assert(s.tutorialDone && loaded.state.tutorialDone);
const again=new Game('second-visit',null,true);for(let i=0;i<120;i++)again.step(1/30,{pay:true});
assert(again.state.tutorialDone && again.state.intro.clockStarted);
assert.equal(again.state.player.x,again.state.intro.triggerX);
console.log('通过：首访停钟、正常拾满十币、点火前禁抛、两人实际收币、弓锤顺序、等待城墙完工、跑马、十五秒收尾、续档与重访跳过。');
