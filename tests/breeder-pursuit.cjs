const assert=require('node:assert/strict');
const Game=require('../game.js');
const native=require('./original-breeder-pursuit.json');
const U=40,dt=1/native.hz;
function fixture(name,x) {
  const game=new Game('breeder-chase');game.skipTutorial();
  const s=game.state;s.people=[];s.enemies=[];s.sites=[game.camp];s.animals=[];s.coins=[];s.tools=[];
  s.player.coins=30;s.player.grace=0;
  const absolute=v=>game.center+(v-native.campX)*U;
  const kind=name==='east-killer'?'killer':'breeder',hp=kind==='killer'?5000:70;
  const e={id:game.id(),kind,hp,maxHp:hp,x:absolute(x),y:0,side:x<native.campX?-1:1,dir:1,home:absolute(x),cooldown:0};
  s.enemies.push(e);
  return {game,s,e,absolute};
}
for(const [name,actor] of Object.entries(native.actors)){
  const ticks=new Map(actor.moments.map(row=>[row[0],row]));
  const {game,s,e,absolute}=fixture(name,ticks.get(0)[1]),trace=[],spawns=[];
  const changes=new Map(native.riderChanges);
  let maximum=0,latched=null,resumed;
  for(let frame=1;frame<=920;frame++){
    const old=s.enemies.length;
    if(frame===1 || changes.has(frame))s.player.x=absolute(frame===1?changes.get(0):changes.get(frame));
    s.elapsed=18.62133+frame*dt;
    // The native objects start their movement goal in their first rendered frame.
    if(frame>1)game.enemyTick(dt);
    if(frame===300 && name==='remote')game.launch(e.x,e.y,e,'blade',1,-1);
    if(s.enemies.length>old)spawns.push([frame,s.enemies.length-old]);
    if(latched===null && e.bossState?.reachedCamp)latched=frame;
    if(frame===250)resumed=Game.load(game.save());
    if(resumed && frame>250){
      resumed.state.player.x=s.player.x;resumed.state.elapsed=s.elapsed;resumed.enemyTick(dt);
      const r=resumed.state.enemies.find(q=>q.id===e.id);
      if(frame===300 && name==='remote')resumed.launch(r.x,r.y,r,'blade',1,-1);
      assert.equal(r.x,e.x);assert.equal(r.bossState.goal,e.bossState.goal);
    }
    if(ticks.has(frame)){
      const row=ticks.get(frame),x=(e.x-game.center)/U+native.campX;
      maximum=Math.max(maximum,Math.abs(row[1]-x));
      trace.push([frame,x,e.vx/U,!!e.bossState?.reachedCamp]);
      if([250,499,780,920].includes(frame) && row[3]==='Chase')assert(Math.abs(e.vx/U-row[2])<.001);
    }
  }
  if(name!=='remote'){
    const marker=actor.moments.find(row=>row[4]);
    assert(Math.abs(latched-marker[0])<=2);
    assert(trace.some(row=>row[1]>native.campX+5 && row[2]>0));
    assert(trace.some(row=>row[1]>native.campX+3 && row[2]<0));
  }else assert.equal(latched,null);
  const births=native.children.filter(row=>row[1]===name);
  assert.equal(spawns.length,births.length);
  for(let i=0;i<births.length;i++){
    const [frame,,parentX,facing,children]=births[i];
    assert.equal(spawns[i][1],actor.amount);
    assert(Math.abs(spawns[i][0]-frame)<=12,'三次每秒的前方扫描及吐怪起始帧');
    assert(children.every(x=>(x-parentX)*facing>.79 && (x-parentX)*facing<1.21));
  }
  assert(maximum<.32,'原机采样横向误差 '+name+' '+maximum);
  console.log('繁殖怪原机对照',name,'最大位置差',maximum,'到营火帧',latched,'吐怪',spawns);
}
// One undamaged wall by itself does not cause a brood. A hurt boss can raise
// its next three children even when the monarch is far behind it.
{
  const {game,s,e}=fixture('west',-10);
  s.player.x=e.x-40*U;
  const wall=game.site('wall',e.x+2*U,1,-1);wall.hp=wall.maxHp=25;
  s.elapsed=50;game.enemyTick(dt);
  assert.notEqual(e.action,'puke');
  game.launch(e.x,0,e,'blade',1,-1);
  for(let f=1;f<=18;f++){s.elapsed=50+f*dt;game.enemyTick(dt);}
  assert.equal(s.enemies.filter(q=>q.kind==='greed').length,3);
}
