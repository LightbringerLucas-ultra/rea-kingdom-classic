const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const Game=require('../game.js'),sample=require('./original-troll-recovery.json');
const root=path.resolve(__dirname,'..');
const world=vm.createContext({Image:class{naturalWidth=1024;complete=true;}});
for(const file of ['assets/actor-frames.js','sprites.js'])
  vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),world);
const frames=world.CLASSIC_ACTOR_FRAMES;
const frameNumbers=new Map(frames.frames.map((frame,index)=>[frame.slice(0,4).join(','),index]));
function draw(actor,clock){
  let image;
  const g={save(){},restore(){},translate(){},scale(){},drawImage(bitmap,x,y,w,h){image=frameNumbers.get([x,y,w,h].join(','));}};
  assert(world.localClassicActor(g,actor.kind,0,0,actor,clock,false));
  return image;
}
const poseFrames={troll_recover_0:frames.clips.troll_recover.keys[0][1],troll_recover_3:frames.clips.troll_stand.keys[0][1]};
for(const hit of sample.hits){
  let game=new Game('recovery-'+hit.walletBefore),s=game.state;
  game.skipTutorial();
  s.people=[];s.enemies=[];s.coins=[];s.player.x=game.center;s.player.coins=hit.walletBefore;
  let actor={id:game.id(),kind:'greed',hp:1,maxHp:1,x:game.center,y:0,side:1,dir:1,home:game.center+4000,cooldown:0};
  s.enemies.push(actor);
  game.enemyTick(1/sample.rate);
  assert.equal(s.player.coins,hit.walletBefore-1);
  for(const [frame,clip,nativeSprite] of hit.frames){
    if(frame)game.enemyTick(1/sample.rate);
    if(frame===5){
      game=Game.load(game.save());s=game.state;actor=s.enemies.find(e=>e.id===actor.id);
    }
    assert.equal(draw(actor,frame/sample.rate),poseFrames[nativeSprite],clip+' '+frame);
    assert(actor.recoveringLoot);
  }
}
console.log('通过原版掠夺怪两次撞落金币后连续 30 帧的收势图像，以及受击方钱包和中途续档。');
