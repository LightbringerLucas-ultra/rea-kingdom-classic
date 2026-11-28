'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const data = require('./original-archer-boarding.json');
const root = path.resolve((require.main === module && process.argv[2]) || path.join(__dirname, '..'));
const Game = require(path.join(root, 'game.js'));
const posts = require(path.join(root, 'tower-posts.js'));

function scenario(sample) {
  const game = new Game('guard-slot-approach');
  game.skipTutorial();
  const state = game.state;
  state.people=[];state.animals=[];state.enemies=[];state.coins=[];state.kingdomSafe=true;
  const tower=game.site('tower',game.center+sample.towerX*40,4,-1);
  tower.level=sample.level-1;state.sites=[game.camp,tower];
  const start=sample.rows[0];
  const archer=game.person('archer',game.center+40*start[1],-1);
  for(const x of sample.otherArchers)game.person('archer',game.center+40*x,1);
  archer.vx=40*start[3];archer.goal=game.center+sample.startGoal*40;
  archer.fieldStep=sample.startTime-sample.startFixedTime;
  archer.fieldOrder={speed:sample.startSpeed,arrived:!sample.startMoving};
  game.complete(tower);
  assert.equal(tower.guardPosts[0],archer.id);
  return {game, archer, tower};
}

assert.equal(data.initialSample.arrivedFrame-data.initialSample.assignedFrame,60);
for(const sample of data.runs) {
  const {game,archer,tower}=scenario(sample);
  let maxX=0,maxV=0,restored=null;
  for(const [frame,x,y,v,goalSpeed,state,moving,seated,kinematic,canGrabCoins] of sample.rows) {
    if(frame>sample.assigned) {
      game.step(1/30);
      if(restored)restored.step(1/30);
    }
    const post=posts.position(game.state,archer);
    const dx=Math.abs((archer.x-game.center)/40-x), dv=Math.abs(archer.vx/40-v);
    maxX=Math.max(maxX,dx);maxV=Math.max(maxV,dv);
    assert.equal(Boolean(post),seated,'post frame '+frame);
    assert.equal(kinematic,seated);
    assert.equal(canGrabCoins,!seated);
    if(seated){
      assert.equal(archer.x,game.center+sample.slotX*40);
      assert.deepEqual(post,{x:archer.x,y:(y-.875)*40});
    } else if(frame>sample.assigned){
      assert.equal(archer.goal,game.center+sample.slotX*40);
      assert.equal(goalSpeed,sample.runSpeed);
    }
    if(frame===sample.assigned+7)restored=Game.load(game.save());
    if(restored) {
      const a=restored.state.people.find(person=>person.id===archer.id);
      assert.deepEqual([a.x,a.vx,a.goal,a.guardState],[archer.x,archer.vx,archer.goal,archer.guardState]);
    }
  }
  console.log('原机入塔',sample.assigned,sample.entered,'帧；位置最大偏差',maxX,'速度最大偏差',maxV);
  assert(maxX<.0001 && maxV<.0001,'逐帧位置与速度');
}
{
  const {game,archer,tower}=scenario(data.runs[0]);
  const drop=()=>{const coin=game.coin(archer.x,0,0,false,.18*40,0);coin.hunt=true;return coin;};
  const onRoad=drop();game.collectForPerson(archer);assert(onRoad.taken);
  for(let n=0;n<200 && !posts.position(game.state,archer);n++)game.step(1/30);
  assert(posts.position(game.state,archer));
  const afterEntry=drop();game.collectForPerson(archer);assert(!afterEntry.taken);
  const legacy=JSON.parse(game.save()),old=legacy.people.find(a=>a.id===archer.id);
  delete old.guardState;old.x=old.goal=tower.x;
  const resumed=Game.load(legacy),guard=resumed.state.people.find(a=>a.id===archer.id);
  assert.equal(posts.position(resumed.state,guard).x,archer.x);
  old.x=tower.x-3*40;
  const walking=Game.load(legacy),traveller=walking.state.people.find(a=>a.id===archer.id);
  assert.equal(traveller.guardState,'queued');assert.equal(posts.position(walking.state,traveller),null);
}
{
  const n=data.menu;
  assert.equal(n.saved.seated,false);assert.equal(n.saved.canGrabCoins,true);
  assert.equal(n.applying.x,n.saved.x);assert.equal(n.applying.y,n.saved.y);
  assert.equal(n.firstVisible.frame,0);assert.equal(n.firstVisible.seated,true);
  assert.equal(n.firstVisible.x,n.slotX);assert.equal(n.firstVisible.y,n.slotY);
  assert.equal(n.firstVisible.kinematic,true);assert.equal(n.firstVisible.canGrabCoins,false);
  const {game,archer}=scenario(data.runs[0]);
  for(let i=0;i<7;i++)game.step(1/30);
  assert.equal(archer.guardState,'running');
  const ordinary=Game.load(game.save());
  assert.equal(ordinary.state.people.find(a=>a.id===archer.id).x,archer.x);
  const menu=Game.loadMenuSave(game.saveForMenu()),seated=menu.state.people.find(a=>a.id===archer.id);
  assert.equal(archer.guardState,'running');
  assert.equal(seated.guardState,'seated');assert.equal(seated.vx,0);
  assert.deepEqual(posts.position(menu.state,seated),{x:game.center+n.slotX*40,y:(n.slotY-.875)*40});
  const second=Game.loadMenuSave(menu.saveForMenu()),again=second.state.people.find(a=>a.id===archer.id);
  assert.deepEqual([again.x,again.station,again.guardState],[seated.x,seated.station,seated.guardState]);
  console.log('途中菜单实存实读：保存坐标',n.saved.x,'读档首帧坐标',n.firstVisible.x,n.firstVisible.y);
}
