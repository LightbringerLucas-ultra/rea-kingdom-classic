const assert=require('node:assert/strict');
const Game=require('../game.js');
const evidence=require('./original-wildlife-scanner.json');
const U=40;
const sorted=ids=>[...ids].sort((a,b)=>a-b);
function actor(g,kind,id,x,y,dir=1){
  return {id,kind:kind==='d'?'deer':'rabbit',x:g.center+x*U,y:(y-.875)*U,dir,hp:2};
}
function field(){
  const g=new Game('wildlife-scanner'),s=g.state;
  g.skipTutorial();g.camp.level=1;s.people=[];s.animals=[];s.enemies=[];s.coins=[];
  s.sites=[g.camp];s.time=.2;s.kingdomSafe=true;return g;
}
function nativeQueries(){
  const g=field(),s=g.state,p=g.person('archer',g.center,1),h=evidence.holdout;
  const catalogue=new Map();
  p.wildlifeScan={last:Math.fround(h.birth[2]),members:[]};
  let refreshed=0,instantWrong=0,matchedIndependent=0;
  for(const [frame,now,last,x,members,expected] of h.queries){
    s.elapsed=now;p.x=g.center+x*U;p.y=(.882499754-.875)*U;
    const scan=h.refreshes[frame],independent=h.nearby[frame];
    const world=new Map();
    if(scan){
      for(const [kind,id,pos,y,dir] of scan[1]){
        const a=actor(g,kind,id,pos,y,dir);catalogue.set(id,a);world.set(id,a);
      }
    }else{
      for(const [id,pos] of members){
        const a=catalogue.get(id);assert(a);
        a.x=g.center+pos*U;world.set(id,a);
      }
    }
    if(independent){
      for(const [kind,id,pos,y,left,right] of independent){
        const a=actor(g,kind,id,pos,y,pos-left>right-pos?-1:1);
        if(!world.has(id))world.set(id,a);
      }
    }
    if(h.instant[frame]){
      let naive=null,nearest=5.5;
      for(const [id,pos] of h.instant[frame]){
        const gap=Math.abs(pos-x);
        if(gap<=nearest){nearest=gap;naive=id;}
      }
      matchedIndependent++;
      if(naive!==expected)instantWrong++;
    }
    s.animals=Array.from(world.values());
    const old=p.wildlifeScan.last,chosen=g.closestWildlife(p);
    if(p.wildlifeScan.last!==old)refreshed++;
    assert.equal(p.wildlifeScan.last,Math.fround(last),'last refresh at '+frame);
    assert.deepEqual(sorted(p.wildlifeScan.members),sorted(members.map(row=>row[0])),'members at '+frame);
    assert.equal(chosen?.id??null,expected,'closest at '+frame);
  }
  assert.equal(refreshed,Object.keys(h.refreshes).length);
  assert(instantWrong>0);
  return {queries:h.queries.length,refreshed,matchedIndependent,instantWrong};
}
function independentRefreshes(){
  const g=field(),s=g.state,p=g.person('archer',g.center,1);
  for(const [frame,x,y,members,bodies] of evidence.training.refreshes){
    s.elapsed=frame/30;p.x=g.center+x*U;p.y=(y-.875)*U;
    p.wildlifeScan={last:0,members:[]};
    s.animals=bodies.map(([kind,id,pos,ay,left,right])=>actor(g,kind,id,pos,ay,pos-left>right-pos?-1:1));
    g.closestWildlife(p);
    assert.deepEqual(sorted(p.wildlifeScan.members),sorted(members));
  }
}
function menuAndFlee(){
  for(const run of evidence.menu){
    for(const awake of run.events.filter(r=>r[0]==='Awake')){
      const restored=run.events.find(r=>r[0]==='ApplyData'&&r[1]===awake[1]);
      assert.deepEqual(awake.slice(1),restored.slice(1));
      assert.equal(awake[2],0);assert(awake[3]-awake[4]>=0 && awake[3]-awake[4]<=1);
      assert.equal(awake[5],'Stand');assert.equal(awake[6],'');
    }
  }
  const g=field(),s=g.state,p=g.person('archer',g.center+15*U,1);
  const deer=actor(g,'d',g.id(),16,.8825);s.animals=[deer];s.elapsed=10;
  p.wildlifeScan={last:8,members:[]};assert.equal(g.closestWildlife(p).id,deer.id);p.huntTarget=deer.id;
  p.archerFlee={dir:-1,until:12};
  const snap=g.save(),resume=Game.load(snap);
  assert.deepEqual(resume.state.people[0].wildlifeScan,p.wildlifeScan);
  assert.deepEqual(resume.state.people[0].archerFlee,p.archerFlee);
  const slot=g.saveForMenu(),savedPerson=JSON.parse(slot).people[0];
  assert(!('wildlifeScan' in savedPerson) && !('archerFlee' in savedPerson) && !('huntTarget' in savedPerson));
  assert.deepEqual(p.wildlifeScan.members,[deer.id]);
  const menu=Game.loadMenuSave(slot),fresh=menu.state.people[0];
  assert.deepEqual(fresh.wildlifeScan.members,[]);assert.equal(fresh.huntTarget,undefined);
  assert.equal(fresh.archerFlee,undefined);
  assert(fresh.wildlifeScan.last>=s.elapsed-1 && fresh.wildlifeScan.last<=s.elapsed);
  for(const [mode,canShoot] of evidence.menu[1].decisions){
    p.timer=0;p.aim=null;p.volley=null;p.huntTarget=null;
    p.archerFlee=mode==='Flee'?{dir:-1,until:12}:null;
    g.soldierTick(p,0,1/30);assert.equal(Boolean(p.aim),canShoot,mode);
    assert.equal(p.huntTarget===deer.id,canShoot);
  }
  p.aim=null;p.volley=null;p.timer=0;p.archerFlee=null;
  s.enemies=[{id:g.id(),kind:'greed',x:p.x+3.5*U,hp:1}];
  g.marchPerson(p,1/30);assert.equal(p.archerFlee.until,12);
  s.enemies=[];s.elapsed=11.9;g.marchPerson(p,1/30);g.soldierTick(p,0,1/30);assert(!p.aim);
  s.elapsed=12.01;g.marchPerson(p,1/30);g.soldierTick(p,0,1/30);assert(p.aim);
}
function verify(){const stats=nativeQueries();independentRefreshes();menuAndFlee();console.log('原机猎物扫描、缓存返回、逃跑及正常菜单恢复均通过。',stats);}
module.exports={verify,nativeQueries};if(require.main===module)verify();
