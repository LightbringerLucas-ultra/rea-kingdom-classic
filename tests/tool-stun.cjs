const assert=require('node:assert/strict');
const Game=require('../game.js'),native=require('./original-tool-stun.json');
const step=1/native.rateHz;
function setup(role) {
  const game=new Game('dropped-bow-stun');game.skipTutorial();
  const s=game.state,x=game.center+800;
  s.people=[];s.coins=[];s.tools=[];s.enemies=[];s.animals=[];s.waves=[];
  s.sites=[game.camp];s.player.x=game.center;
  const p=game.person(role,x,1);
  return {game,s,x,p};
}
function attack(game,person,timeout) {
  const s=game.state;
  s.enemies=[{id:game.id(),kind:'greed',x:person.x,y:0,side:1,home:s.width-100,
    hp:1,maxHp:1,dir:-1,cooldown:0,retaliation:false}];
  // The timeout was sampled from the original on this hit. Replay the same draw.
  const random=game.random;
  game.random=()=>(timeout-1.5)/1.5;
  game.enemyTick(1/30);game.random=random;
  s.enemies=[];
}
{
  const {game,s,p}=setup('archer'),sample=native.actualDamage;
  p.held=0;attack(game,p,sample.timeout);
  assert.equal(p.role,'citizen');assert.equal(s.tools[0].kind,'bow');
  assert(p.stunned);assert(Math.abs(p.invulnerable-sample.timeout)<1e-6);
  // This native contact fixture aligns the victim to the bow and zeroes horizontal velocity every frame.
  delete p.shove;
  p.x=s.tools[0].x;p.goal=p.x;
  const coin=game.coin(p.x,0,0,false,0,0);
  game.collectResidentCoin(coin);assert(!coin.taken);
  s.coins=[];
  const resumed=Game.load(game.save()),id=p.id;
  for(const run of [game,resumed]){
    const person=run.state.people.find(q=>q.id===id);
    let wokeAt,gotToolAt,stoodUp=false;
    for(let i=1;i<=sample.firstEquipped+4;i++){
      const x=run.state.tools[0].x;
      person.x=x;person.goal=x;
      run.step(step,{});
      if(person.stunned){
        assert.equal(person.role,'citizen');assert.equal(run.state.tools.length,1);
        assert.equal(person.x,x);assert.equal(person.task,null);
        if(person.action==='getup')stoodUp=true;
      }else{
        wokeAt??=i;
        if(person.role==='archer'){gotToolAt=i;break;}
      }
    }
    assert(stoodUp);
    assert(Math.abs(wokeAt-(sample.firstAwake??sample.activeFrames))<=2,'recovery frame '+wokeAt);
    assert(Math.abs(gotToolAt-sample.firstEquipped)<=2,'pickup frame '+gotToolAt);
    assert.equal(run.state.tools.length,0);
  }
  assert.deepEqual(JSON.parse(game.save()),JSON.parse(resumed.save()));
}
{
  const {game,s,p,x}=setup('citizen');
  // Two coins initially: the hit leaves one, so this person keeps the same job.
  p.held=2;
  const sample=native.stunnedContact;
  attack(game,p,sample.timeout);assert.equal(p.role,'citizen');assert(p.stunned);
  const other=game.person('citizen',x+200);
  s.tools=[{id:game.id(),kind:'bow',x,stock:1,side:1}];
  other.peasantOrder={scanAt:0,globalAt:20};
  game.step(1/30);assert.equal(other.task,s.tools[0].id);assert.equal(p.task,null);
  other.x=x;game.step(1/30,{});
  assert.equal(other.role,'archer');assert.equal(p.role,'citizen');assert.equal(s.tools.length,0);
  assert.equal(sample.firstEquipped,sample.firstAwake+1);
}
{
  const {game,s,p,x}=setup('citizen');p.invulnerable=1.5;
  s.tools=[{id:game.id(),kind:'hammer',x,stock:1,side:1}];
  const older=JSON.parse(game.save());assert(!('stunned' in older.people[0]));
  const restored=Game.load(older);restored.step(1/30,{});
  assert.equal(restored.state.people[0].role,'builder','a previous save with ordinary damage protection still equips');
}
console.log('通过原版居民眩晕踩弓、弓手受伤掉弓后重新拾取、同位清醒居民截取、钱包和续档。');
