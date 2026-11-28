// Kingdom: Classic build 1062187. Measurements are in Unity units, with +y up.
(() => {
  'use strict';
  const box = typeof module !== 'undefined' && module.exports ? require('./vendor/planck.js') : globalThis.planck;
  const worlds = new WeakMap();
  const stepTime = .02;
  const coinHull = [[-.0737858,.0445557],[-.1120472,.00208855],[-.0710068,-.0466499],
    [.0710144,-.0482502],[.1163940,-.00409698],[.0682983,.0433903]];
  const bowl = [[.3309884,.0013130],[.1791101,.2681510],[.2928829,.5062256],[.3481007,.4760876],
    [.4636822,-.7294674],[-.5333443,-.7304230],[-.3346443,.4714375],[-.2730312,.4996262],
    [-.2016425,.2303798],[-.3624377,-.0677426],[-.3436675,-.3755066],[-.1779380,-.5056584],
    [.0092816,-.5515950],[.2333207,-.4949353],[.3615403,-.2800725]];
  // Native raycasts through the bag found eight internal edges, forming these
  // nine convex pieces. They affect impacts near the joins of the inner rim.
  const bowlParts=[[0,1,2],[4,12,13],[14,0,2,3,4],[4,13,14],[5,9,10],
    [11,12,4,5],[5,10,11],[6,7,8,9],[9,5,6]];
  const coinCenter=box.Vec2(.000641254359,-.00170838472);
  // Unity reports rotational inertia about the center of mass. Planck expects
  // the value about the local origin when mass data are assigned directly.
  const coinMass={mass:1,center:coinCenter,I:.00363143743+coinCenter.lengthSquared()};
  // The two original ground triggers share this outline and the same y offset.
  // It is split into three convex areas for Box2D's polygon fixtures.
  const ground = [[-.5681248,.1221654],[.5482960,.1522233],[.6006317,.9918992],
    [2.259346,.9832417],[2.259052,-.7700503],[-2.321949,-.7730754],
    [-2.330345,1.0302236],[-.5736732,1.0278413]].map(([x,y]) => [x,y-.93]);
  const vecs = vertices => vertices.map(([x,y]) => box.Vec2(x,y));
  const coinShape = box.Polygon(vecs(coinHull));
  const area = Math.abs(coinHull.reduce((sum,[x,y],i) => {
    const [nx,ny]=coinHull[(i+1)%coinHull.length];
    return sum+x*ny-y*nx;
  },0))/2;

  function insert(sim,coin,asleep=false) {
    const body=sim.world.createDynamicBody({position:box.Vec2(coin.x,coin.y),angle:coin.angle,
      linearDamping:.7,angularDamping:.05,gravityScale:.6,userData:coin.id});
    const layer=coin.layer;
    body.createFixture(coinShape,{density:1/area,friction:.1,restitution:.5,
      filterCategoryBits:layer,filterMaskBits:1|(layer===8?0:layer)});
    body.setMassData(coinMass);
    if(asleep)body.setAwake(false);
    sim.bodies.set(coin.id,body);
  }
  function remove(sim,id) {
    const body=sim.bodies.get(id);
    if(body){sim.world.destroyBody(body);sim.bodies.delete(id);}
  }
  function physicalStep(sim) {
    sim.world.step(stepTime,8,3);
    const fallen=Array.from(sim.fallen);
    for(const id of fallen)remove(sim,id);
    sim.fallen.clear();
    return fallen;
  }
  function apply(sim,event) {
    if(event.add)insert(sim,event.add);
    else remove(sim,event.remove);
  }
  function makeWorld(purse) {
    const world=new box.World(box.Vec2(0,-15));
    // The BagCoin prefab uses discrete collision detection.
    world.setContinuousPhysics(false);
    const sim={world,bodies:new Map(),fallen:new Set()};
    const rim=world.createBody();
    for(const indices of bowlParts){
      const vertices=vecs(indices.map(i=>bowl[i]));
      rim.createFixture(box.Polygon(vertices),{friction:.4,filterCategoryBits:1});
    }
    for(const corners of [[0,1,4,5],[1,2,3,4],[5,6,7,0]]) {
      rim.createFixture(box.Polygon(vecs(corners.map(i=>ground[i]))),{isSensor:true,filterCategoryBits:1});
    }
    world.on('begin-contact',contact => {
      const a=contact.getFixtureA(), b=contact.getFixtureB();
      const chip=a.isSensor()?b:b.isSensor()?a:null;
      if(chip)sim.fallen.add(chip.getBody().getUserData());
    });
    for(const c of purse.base)insert(sim,c,true);
    // Recreate the contact solver after loading a mid-flight save. Include actions
    // issued after the last full physics step, when the fractional clock was saved.
    let next=0;
    for(let frame=0;frame<=purse.frame;frame++){
      while(next<purse.events.length && purse.events[next].frame===frame)apply(sim,purse.events[next++]);
      if(frame<purse.frame)physicalStep(sim);
    }
    worlds.set(purse,sim);
    return sim;
  }
  function migrate(p) {
    p.serial=0;p.frame=0;p.remainder=0;p.events=[];p.still=true;
    for(const c of p.stack){
      c.id=++p.serial;c.layer=c.front?2:4;c.angle=0;c.variant=c.id-1;
    }
    p.base=p.stack.map(c=>({...c}));p.version=2;
  }
  function update(game,dt) {
    const s=game.state, p=s.player, bag=s.purse??={stack:[],timer:0};
    if(bag.version!==2)migrate(bag);
    bag.adding??=bag.timer>0;
    if(bag.adding){
      bag.timer-=dt;
      if(bag.timer< -1e-8){bag.adding=false;bag.timer=0;}
    }
    // Unity's fixed clock keeps running even with no awake coins in the bag.
    // Retain its fractional step so the next deposit starts on the same clock.
    if(bag.stack.length===p.coins && bag.still){
      bag.remainder+=dt;
      bag.remainder-=Math.floor((bag.remainder+1e-9)/stepTime)*stepTime;
      return;
    }
    const sim=worlds.get(bag)||makeWorld(bag);
    function record(event){
      event.frame=bag.frame;bag.events.push(event);apply(sim,event);bag.still=false;
    }
    // The native scene solves its fixed steps before the frame can insert the next coin.
    bag.remainder+=dt;
    while(bag.remainder+1e-9>=stepTime) {
      bag.remainder-=stepTime;bag.frame++;
      for(const id of physicalStep(sim)){
        const i=bag.stack.findIndex(c=>c.id===id);
        if(i<0)continue;
        bag.stack.splice(i,1);p.coins--;
        const coin=game.tossWalletCoin();coin.waterBound=game.random()<.5;
        game.recordEvent('overflow');
      }
    }
    while(bag.stack.length>p.coins)record({remove:bag.stack.pop().id});
    if(bag.stack.length<p.coins && !bag.adding){
      const count=bag.stack.length;
      const layer=count>=300?8:count<8||count%2===0?2:4;
      // The existing simulation sampled one entry per coin. Use disjoint random
      // bits for position and integer angle so extra visual detail does not
      // change the wildlife, resident or raid random stream of existing maps.
      const bits=Math.floor(game.random()*0x100000000)>>>0;
      const chip={id:++bag.serial,x:((bits>>>8)/0x1000000-.5)*.4,y:1,
        angle:(Math.floor((bits&255)*60/256)-30)*Math.PI/180,layer,variant:count};
      record({add:{...chip}});bag.stack.push(chip);bag.timer=.15;bag.adding=true;
      bag.lastDeposit=s.elapsed;
    }
    let resting=true;
    for(const c of bag.stack){
      const body=sim.bodies.get(c.id),pos=body.getPosition();
      c.x=pos.x;c.y=pos.y;c.angle=body.getAngle();
      if(body.isAwake())resting=false;
    }
    if(resting){
      bag.still=true;bag.base=bag.stack.map(c=>({...c}));
      bag.frame=0;bag.events=[];worlds.delete(bag);
    }
  }
  function layers(view,t) {
    if(!view.phase)return {back:0,front:0,closed:0,coins:false};
    const age=Math.max(0,t-view.at),from=view.from;
    // DOTween's default OutQuad easing. Each sprite has its own fade track.
    const fade=(a,b,u)=>b+(a-b)*(1-Math.min(1,Math.max(0,u)))**2;
    if(view.phase==='opening'){
      return {back:fade(from.back,1,age/.1),front:fade(from.front,1,age/.1),
        closed:age<.3?fade(from.closed,1,age/.05):fade(1,0,(age-.3)/.3),coins:age>=.1||from.coins};
    }
    return {back:fade(from.back,0,(age-.5)/.2),front:fade(from.front,0,(age-.5)/.1),
      closed:age<.5?fade(from.closed,1,age/.3):fade(1,0,(age-.5)/.2),coins:from.coins&&age<.3};
  }
  function display(view,state,selected) {
    const t=state.elapsed, count=state.player.coins, target=selected&&!selected.disabled?selected.entity?.id:null;
    if(view.source!==state)Object.assign(view,{source:state,phase:null,count:0,selected:null,deposit:null,hideAt:Infinity});
    function begin(phase,at){
      if(view.phase!==phase){view.from=layers(view,at);view.at=at;view.phase=phase;}
    }
    if(t>=view.hideAt){begin('closing',view.hideAt);view.hideAt=Infinity;}
    if(view.selected!==target){
      if(target!=null){begin('opening',t);view.hideAt=Infinity;}
      else if(view.selected!=null)view.hideAt=t+3;
      view.selected=target;
    }
    if(count!==view.count){
      begin('opening',t);view.hideAt=count<view.count?t+5:Infinity;view.count=count;
    }
    const deposit=state.purse?.lastDeposit;
    if(deposit!=null && view.deposit!==deposit){
      view.deposit=deposit;view.schedule=deposit+.15;
    }
    if(view.schedule!=null && t>=view.schedule){view.hideAt=view.schedule+2;view.schedule=null;}
    return layers(view,t);
  }
  update.display=display;
  globalThis.updateClassicPurse=update;
  if(typeof module!=='undefined' && module.exports)module.exports=update;
})();
