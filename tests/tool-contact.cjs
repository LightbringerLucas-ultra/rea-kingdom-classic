const assert=require('node:assert/strict');
const Game=require('../game.js'),native=require('./original-tool-contact.json');
function fixture(){
  const game=new Game('intercept-a-bow');game.skipTutorial();
  const s=game.state,anchor=game.center+1000;
  s.people=[];s.coins=[];s.enemies=[];s.animals=[];s.tax=0;
  const first=game.person('citizen',anchor-3*40),second=game.person('citizen',anchor+12*40);
  s.people=[first,second];
  return {game,s,anchor,first,second};
}
{
  const {game,s,anchor,first,second}=fixture();
  const tool={id:game.id(),x:anchor,stock:1,kind:'bow',side:1};s.tools=[tool];
  s.time=.25;
  first.peasantOrder={globalAt:-1,scanAt:1};
  game.step(1/30);
  assert.equal(first.task,tool.id);assert.equal(tool.toolSlots[0].claimBy,first.id);
  assert.notEqual(second.task,tool.id);
  const capture=native.frames.find(r=>r[0]===14);
  const advance=native.frames.find(r=>r[0]===16);
  second.x=anchor+(capture[2]-capture[3])*40;
  const resumed=Game.load(game.save());
  for(const current of [game,resumed]){
    current.step((advance[0]-capture[0])/native.rate);
    assert.equal(current.state.people.find(a=>a.id===first.id).role,'citizen');
    assert.equal(current.state.people.find(a=>a.id===second.id).role,'archer');
    assert.equal(current.state.tools.length,0);
  }
}
{
  const {game,s,first,second}=fixture(),shop=s.sites.find(b=>b.kind==='hammer');
  shop.stock=1;first.x=shop.x-240;second.x=shop.x+300;
  first.peasantOrder={scanAt:0,globalAt:20};
  game.step(1/30);assert.equal(first.task,shop.id);
  second.x=shop.x+(-1.05+.07)*40;
  game.step(1/30);
  assert.equal(first.role,'citizen');assert.equal(second.role,'builder');assert.equal(shop.stock,0);
}
console.log('通过原版已被认领的弓由实际碰到的居民取得，并验证工具架接触与相同状态的续档。');
