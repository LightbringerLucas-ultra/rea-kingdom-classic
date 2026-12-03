/* Independent combat simulation. Speeds in the classic prefabs are world units/s;
   scene coordinates here use 40 px per world unit. No Unity runtime is required. */
(() => {
  'use strict';
  const U = 40, GRAVITY = 15 * U;
  // Standing archers' root is 0.0075 above the road datum; the hand is 0.4 higher.
  const standingArrowHeight=(.0075+.4)*U;
  const towerPosts=typeof module!=='undefined' && module.exports?require('./tower-posts.js'):globalThis.classicTowerPosts;
  const box2d=typeof module!=='undefined' && module.exports?require('./vendor/planck.js'):globalThis.planck;
  const wreckage=typeof module!=='undefined' && module.exports?require('./wreckage.js'):globalThis.classicSiegeWreckage;
  const crownPhysics=typeof module!=='undefined' && module.exports?require('./crown.js'):globalThis.classicCrown;
  const fieldCoins=typeof module!=='undefined' && module.exports?require('./world-coins.js'):globalThis.classicFieldCoins;
  const kit = {builder:'hammer', archer:'bow', farmer:'scythe', knight:'shield'};
  const reach = (x, y, r) => Math.abs(x - y) <= r;
  function closest(items, x, valid, limit = Infinity) {
    let best = null;
    for (const item of items) {
      const d = Math.abs(item.x - x);
      if (d <= limit && valid(item)) { best = item; limit = d; }
    }
    return best;
  }
  function move(unit, goal, speed, dt) {
    const delta = goal - unit.x;
    if (Math.abs(delta) > 1) unit.dir = Math.sign(delta);
    unit.vx = Math.sign(delta) * Math.min(Math.abs(delta) / dt, Math.max(0,speed));
    unit.x += unit.vx * dt;
    return Math.abs(goal - unit.x);
  }
  const big = e => e.kind === 'ogre' || e.kind === 'breeder' || e.kind === 'killer';
  const boss = e => e.kind === 'breeder' || e.kind === 'killer';
  const airborne = e => e.kind === 'floater';
  function stepGroundGoal(e,dx,direction,speed){
    const desired=direction*speed*(.5+.5*Math.min(1,Math.abs(dx)*2));
    let velocity=(e.vx||0)/U;
    if(direction && (desired-velocity)*direction>0)velocity=desired;
    e.vx=Math.sign(velocity)*Math.max(0,Math.abs(velocity)-.12)*U;
    e.x+=e.vx*.02;
    if(direction)e.dir=direction;
  }
  function marchBoss(game,e,dt,stopping=false){
    const s=game.state,b=e.bossState??={};
    if(!stopping && !b.goal)b.goal=b.reachedCamp && s.player.crowned?'rider':'camp';
    const goal=b.goal==='rider'?s.player.x:game.center;
    b.phase=(b.phase||0)+dt;
    while(b.phase>=.02-1e-8){
      b.phase-=.02;
      const dx=(goal-e.x)/U;
      if(!stopping && Math.abs(dx)<=1/16){
        if(b.goal==='camp')b.reachedCamp=true;
        delete b.goal;stopping=true;
      }
      const direction=stopping?0:Math.sign(dx);
      stepGroundGoal(e,dx,direction,e.kind==='killer'?1:1.2);
    }
  }
  function brood(game,e){
    const s=game.state,b=e.bossState??={},now=s.elapsed;
    if(b.spawnAt!==undefined){
      if(now+1e-8>=b.spawnAt){
        for(let i=0;i<3;i++){
          const x=e.x+(e.dir||-e.side)*(.8+.4*game.random())*U;
          const child={id:game.id(),kind:'greed',hp:1,maxHp:1,x,y:0,side:e.side,dir:-e.side,
            home:e.home,cooldown:1,retaliation:e.retaliation,action:'walk',loot:'',flee:false};
          startRaiderMarch(game,child);s.enemies.push(child);
        }
        delete b.spawnAt;b.resumeAt=now+1;
      }
      e.action='puke';return true;
    }
    if(now<(b.resumeAt??0)){e.action='puke';return true;}
    delete b.resumeAt;
    // The old edition stored a single cooldown on each boss.
    if(e.nextBrood!==undefined){b.lastBrood??=e.nextBrood-10;delete e.nextBrood;}
    if(now-(b.lastBrood??0)<=10)return false;
    if(now>=(b.scanAt??0)){
      b.scanAt=now+1/3;
      const center=s.player.x-.05*U*(s.player.dir||1);
      const ahead=(center-e.x)*(e.dir||-e.side)/U;
      b.seesRider=ahead>=-.38 && ahead<=8.38;
    }
    if(!b.seesRider && !b.wounded)return false;
    b.lastBrood=now;b.spawnAt=now+.5;delete b.goal;
    e.action='puke';return true;
  }
  function startRaiderMarch(game,e){
    if(big(e)||airborne(e))return;
    const variation=(Math.imul(e.id ^ game.state.rng,2654435761)>>>0)/4294967296;
    e.march={time:0,multiplier:.2+.5*variation};
  }
  // Each ordinary raider holds one march direction until its chase interval ends.
  // Exact simulation snapshots retain the interval. A menu load restarts the coroutine.
  function trollMarchGoal(game, enemy, dt) {
    const now = enemy.march.time;
    let chase = enemy.march.chase;
    if (!chase || now >= chase.until) {
      const s = game.state;
      const target = s.player.crowned ? s.player : s.crown;
      const direction = target ? (target.x > enemy.x ? 1 : -1) : (game.random() > .5 ? 1 : -1);
      const wait = 3 + 2 * game.random();
      // The wait completes, the state starts again, and its initial yield ends.
      chase = {direction, until:now + wait + 2 * dt};
      enemy.march.chase = chase;
    }
    return enemy.x + chase.direction * U;
  }
  function walkRaider(e,goal,speed,dt,stopAtGoal=false){
    const physicsStep=.02;
    const end=Math.floor((e.march.time+1e-8)/physicsStep);
    const start=Math.floor((e.march.time-dt+1e-8)/physicsStep);
    for(let frame=start+1;frame<=end;frame++){
      const factor=frame<=2?0:frame<=102?e.march.multiplier:1;
      // Ground friction removes 0.12 units/s in each native physics step.
      if(stopAtGoal){
        const dx=(goal-e.x)/U;
        if(Math.abs(dx)<=1/16)return 0;
        stepGroundGoal(e,dx,Math.sign(dx),speed*factor);
      }else move(e,goal,Math.max(0,speed*factor-.12)*U,physicsStep);
    }
    return Math.abs(goal-e.x);
  }
  function carryingSpoils(e){return !!e.loot && e.loot!=='crown' && !big(e) && !airborne(e);}
  function chooseLootExit(game,e){
    const s=game.state,side=e.x<game.center?-1:1;
    const registered=closest(s.sites,e.x,b=>b.kind==='portal' && (b.level || b.collapsePending || b.outerSpawner) &&
      (b.x<game.center?-1:1)===side);
    // New islands record both concealed edge spawners. Earlier saves use the director's default edge positions.
    const outer=s.outerPortalX?s.outerPortalX[side]:(side<0?20:s.width-20);
    let goal=registered?.x;
    if(Number.isFinite(outer) && (goal===undefined || Math.abs(outer-e.x)<Math.abs(goal-e.x)))goal=outer;
    return goal===undefined?{side,remaining:20}:{goal};
  }
  function carrySpoilsHome(game,e,dt){
    const entering=!e.lootExit;
    const exit=e.lootExit??=chooseLootExit(game,e);
    if(exit.goal!==undefined){
      if(walkRaider(e,exit.goal,2.8,dt,true)<=U/16)e.hp=0;
    }else{
      if(entering)return;
      walkRaider(e,e.x+exit.side*U,2.8,dt);
      // WaitForSeconds resumes on the frame after the full 20-second interval.
      if(exit.remaining<=1e-8)e.hp=0;
      else exit.remaining-=dt;
    }
  }
  const atTower = p => p.station && p.guardState==='seated';
  function captured(e) { return e.captives ?? (e.carryingPerson ? [e.carryingPerson] : []); }
  function spill(game, person, count, direction) {
    const field = person === game.state.player ? 'coins' : 'held';
    const n = Math.min(count, person[field] || 0);
    person[field] -= n;
    for (let j = 0; j < n; j++) {
      const royal=person===game.state.player;
      const speed=royal?(3+game.random()*2)*U:(35+35*game.random());
      const origin=person.x+(royal?person.dir*.125*U:0);
      const c=game.coin(origin,direction*speed,.7,royal,(royal?.79:.2)*U,speed);
      c.nobodyUntil=.7;
      c.waterBound = game.random() < .5;
    }
    return n;
  }
  const shovePaths=new WeakMap(),shoveStep=.02;
  const droppedBowPaths=new WeakMap();
  function bowPath(launch) {
    let poses=droppedBowPaths.get(launch);
    if(poses)return poses;
    const v=box2d.Vec2,world=new box2d.World(v(0,-15));
    world.setContinuousPhysics(false);
    world.createBody({position:v(0,.43-.875)}).createFixture(box2d.Box(218,.4375),{friction:.4});
    const body=world.createDynamicBody({position:v(0,launch.y/U),angularDamping:.05});
    body.createFixture(box2d.Box(.06,.205,v(.06,0)),{density:1,friction:.8});
    body.setMassData({mass:1,center:v(.06,0),I:.0152083347+.06*.06});
    body.setLinearVelocity(v(launch.vx,launch.vy));
    body.applyTorque(-.25*launch.vx);
    poses=[{x:0,y:launch.y,angle:0}];
    do{
      world.step(.02,8,3);
      const pos=body.getPosition();
      poses.push({x:pos.x*U,y:pos.y*U,angle:body.getAngle()});
    }while(body.isAwake());
    droppedBowPaths.set(launch,poses);
    return poses;
  }
  let bowSensor;
  function bowTouches(tool,x,y,halfWidth,halfHeight) {
    // Broad phase avoids asking Box2D about unrelated actors on a long island.
    if(Math.abs(x-tool.x)>(halfWidth+.27)*U || Math.abs(y-tool.y/U)>halfHeight+.27)return false;
    const v=box2d.Vec2;
    bowSensor??=box2d.Box(.045,.205,v(.03,0));
    const target=box2d.Box(halfWidth,halfHeight);
    return box2d.testOverlap(bowSensor,0,target,0,
      new box2d.Transform(v(0,tool.y/U),tool.angle||0),new box2d.Transform(v((x-tool.x)/U,y),0));
  }
  function shovePath(initialX,initialY) {
    const v=box2d.Vec2,world=new box2d.World(v(0,-15));
    world.setContinuousPhysics(false);
    world.createBody({position:v(0,.43)}).createFixture(box2d.Box(218,.4375),{friction:.4});
    const body=world.createDynamicBody({position:v(0,.8825),linearVelocity:v(initialX,initialY),linearDamping:1,fixedRotation:true});
    body.createFixture(box2d.Box(.165,.32,v(0,.32)),{density:1/(.33*.64),friction:.4});
    const positions=[{x:0,y:0}];
    let descending=false;
    do {
      world.step(shoveStep,8,3);
      const pos=body.getPosition();
      positions.push({x:pos.x*U,y:pos.y-.8825});
      const vertical=body.getLinearVelocity().y;
      if(descending && positions.groundedAt===undefined && Math.abs(vertical)<1e-6)
        positions.groundedAt=(positions.length-1)*shoveStep;
      if(vertical<0)descending=true;
    }while(body.isAwake());
    return positions;
  }
  function stunPeasant(game,p,damage,direction,minForce=4.5) {
    p.invulnerable=damage+.5+1.5*game.random();
    p.stunDuration=p.invulnerable;
    const speed=(minForce+game.impactRandom())*Math.SQRT1_2;
    p.shove={start:p.x,vx:direction*speed,vy:speed,lift:0};
    p.stunned=true;p.action='stunned';p.vx=0;p.goal=p.x;p.task=null;
    if(direction)p.dir=-direction;
  }
  function hitPerson(game, p, damage, direction) {
    if (p === game.state.player) {
      if (!p.crowned || p.grace > 0) return;
      p.grace = 1.2;
      if (spill(game, p, damage, direction)) return;
      p.crowned = false;
      const impulse=(3+3*game.random())*U;
      game.state.crown = crownPhysics.create(p,direction*impulse,impulse);
      game.say('皇冠掉落，赶在贪婪怪之前拾回！');
      return;
    }
    if (p.invulnerable > 0 || p.captured || p.role === 'vagrant' || p.role === 'merchant') return;
    p.invulnerable = 1.5;
    if (p.role==='knight') {
      p.blockUntil=game.state.elapsed+1;p.dir=-direction||p.dir;p.action='block';p.vx=0;
      for(let i=0;i<damage && p.held>0;i++) if(game.random()<.4) spill(game,p,1,direction);
      if(p.held>1) return;
      for(const follower of game.state.people){
        if(follower.knightId!==p.id)continue;
        follower.knightId=null;follower.party=null;delete follower.followGap;
      }
      const rack=game.state.sites.find(b=>b.kind==='shield' && b.id===p.shieldId);
      if(rack){rack.shieldBroken=true;delete rack.bannerRaisedAt;}
      delete p.shieldId;delete p.rank;delete p.slash;delete p.blockUntil;
    } else if (p.role==='citizen') {
      spill(game,p,damage,direction);
      if(p.held>0){stunPeasant(game,p,damage,direction);return;}
    }
    const minForce=p.role==='knight'?2:4.5;
    const tool = p.role==='knight' ? null : kit[p.role];
    if (tool) {
      const dropped={id:game.id(),x:p.x+direction*9,kind:tool,stock:1,side:p.side};
      if(tool==='bow'){
        const speed=(2+2*game.impactRandom())*Math.SQRT1_2;
        dropped.x=p.x-.1*(p.dir||1)*U;dropped.y=(.3+.0075)*U;dropped.angle=0;
        dropped.flight={x:dropped.x,y:dropped.y,vx:direction*speed,vy:speed,age:0};
        p.ownDroppedBow=dropped.id;
      }
      game.state.tools.push(dropped);
    }
    game.replaceResidentRole(p,p.role==='citizen'?'vagrant':'citizen');
    p.party=null; p.station=null; p.task=null; p.aim=null; p.volley=null; p.readyToShoot=false; p.home=p.x; p.goal=p.x;
    if(p.role==='citizen')stunPeasant(game,p,damage,direction,minForce);
  }
  function release(game,e) {
    if (e.loot === 'coin') {
      game.coin(e.x,0,.18,false,9,30,e.carriedCoinSlot);
      delete e.carriedCoinSlot;
    }
    if (Object.values(kit).includes(e.loot))
      game.state.tools.push({id:game.id(),kind:e.loot,x:e.x,stock:1,side:e.side});
    for (const id of captured(e)) {
      const p=game.state.people.find(c=>c.id===id);
      if (p) {p.captured=false; p.x=e.x; p.invulnerable=1.5;}
    }
  }
  function hit(game,target,damage,sourceX) {
    if (!target || target.hp <= 0) return;
    target.hp = Math.max(0,target.hp-damage);
    if (target.hp > 0) {
      if(boss(target))(target.bossState??={}).wounded=true;
      if(target.kind==='deer' && Number.isFinite(sourceX))target.startleX=sourceX;
      return;
    }
    if (target.kind === 'portal') {game.destroyPortal(target);return;}
    globalThis.recordClassicActorDeath?.(game.state,target);
    if (target.kind === 'deer' || target.kind === 'rabbit') {
      for (let j=0;j<(target.kind === 'deer'?2:1);j++) {
        const force=target.kind==='deer'?.7:.5;
        game.coin(target.x,(game.random()-.5)*2*force*U,0,false,(target.kind==='deer'?.4:.1)*U,force*U).hunt=true;
      }
      game.recordEvent?.(target.kind === 'deer'?'deerKilled':'rabbitKilled');
    } else {
      release(game,target);
      // The classic kill counter subscribes to troll, squid and ogre deaths.
      if (!boss(target)) game.recordEvent?.('enemyKilled');
    }
  }
  function freeHunter(p) {
    return p.role==='archer' && p.party===null && !p.knightId && !p.station;
  }
  function groundWalkerStep(p,dt,speed,paused,arrival) {
    p.fieldStep=(p.fieldStep||0)+dt;
    while(p.fieldStep>=.02-1e-8){
      p.fieldStep-=.02;
      const gap=(p.goal-p.x)/U;
      if(!paused && Math.abs(gap)<=1/16){
        if(arrival){arrival();p.fieldStep%=.02;return 0;}
        if(p.role==='vagrant' && p.wandering){p.wandering=false;p.finishedWander=true;}
        else if(p.coinFollow!=null)p.coinReached=true;
        else if(p.fieldOrder)p.fieldOrder.arrived=true;
      }
      const desired=paused || p.coinReached || (p.role==='vagrant' && !p.wandering) || (p.fieldOrder?.arrived && !p.coinId)?0:
        Math.sign(gap)*speed*(.5+.5*Math.min(1,Math.abs(gap)*2));
      let v=(p.vx||0)/U;
      if(desired>0 && desired>v || desired<0 && desired<v)v=desired;
      v=Math.sign(v)*Math.max(0,Math.abs(v)-.12)/1.02;
      p.vx=v*U;p.x+=p.vx*.02;
      if(desired)p.dir=Math.sign(desired);
    }
    return Math.abs(p.x-p.goal);
  }
  function canTakeCoin(p,c,seeking=true) {
    if (c.taken || c.waterBound || c.age<(c.nobodyUntil||0) || c.age<c.royalClaimUntil || (c.claim && c.claim!==p.id)) return false;
    if(atTower(p))return false;
    if (p.role==='vagrant') return c.droppedByPlayer;
    return p.role==='knight' ? !seeking || p.held<8 :
      p.role==='archer' && (!seeking || p.held<12) && (c.hunt || c.friendlyClaimedByRider);
  }
  function targetBox(o) {
    if (o.kind==='portal') return [14,0,55];
    if (o.kind==='wall') return [5,0,13+o.level*4];
    if (airborne(o)) return [12,(o.y??75)-10,(o.y??75)+11];
    if (boss(o)) return [18,0,60];
    if (big(o)) return [14,0,40];
    if (o.kind==='deer') return [10,0,23];
    if (o.kind==='rabbit') return [5,0,9];
    return [7,0,22];
  }
  // Arrow fixtures are given in native world units relative to each object's
  // pivot. Structures stand at world y=0, and the road surface is at y=.875.
  function arrowHull(points) {
    const xs=points.map(v=>v[0]),ys=points.map(v=>v[1]);
    return {points,left:Math.min(...xs),right:Math.max(...xs),bottom:Math.min(...ys),top:Math.max(...ys)};
  }
  const box=(l,b,r,t)=>arrowHull([[l,b],[r,b],[r,t],[l,t]]);
  const wallHulls=[null,
    arrowHull([[.22410,1.61255],[.06465,1.20452],[-.22460,1.01354],[-.23475,.82419],[.27395,.82506],[.23334,1.13662],[.33508,1.54994]]),
    arrowHull([[.28692,1.31010],[.14042,1.42708],[.14505,1.91978],[-.16756,1.91255],[-.18034,1.39625],[-.36048,1.23393],[-.37366,.91737],[.35270,.91410]]),
    arrowHull([[.25328,1.27166],[.36181,1.70894],[.23635,1.86693],[-.12912,1.86931],[-.31730,1.65944],[-.36048,1.23393],[-.37366,.91737],[.35270,.91410]]),
    arrowHull([[.29829,1.21164],[.14536,2.04638],[-.05839,2.01438],[-.30796,1.21142],[-.31365,.91737],[.29269,.92160]])];
  const arrowHulls={
    greed:box(-.15,0,.15,.6),ogre:box(-.65,0,.05,1),breeder:box(-.45,0,.45,1.5),
    rabbit:box(-.13,.03,.13,.17),
    floater:arrowHull([[-.52940,.74238],[-.20662,.73891],[.52423,.77541],[.72164,1.09100],[.56824,1.35951],[-.07679,1.33812],[-.57116,.95179]]),
    deer:arrowHull([[.28125,.84375],[.27069,.64865],[-.25615,.54818],[-.36654,.37616],[-.40625,0],[.21875,0],[.32722,.30419],[.57740,.55519],[.59317,.66385],[.44481,.84259]]),
    portal:arrowHull([[-.38474,2.85956],[.32632,2.79319],[.53529,1.66582],[.91153,.92396],[-1.07940,.93299],[-1.01518,1.82659]])};
  function arrowFixture(unit) {
    return unit.kind==='wall'?wallHulls[unit.level]:unit.kind==='killer'?arrowHulls.breeder:arrowHulls[unit.kind]||arrowHulls.greed;
  }
  const fixtureFacing=o=>(o.kind==='wall' || o.kind==='portal'?o.side:o.dir)<0?-1:1;
  const fixtureY=o=>(o.y||0)-(o.kind==='wall' || o.kind==='portal'?.875*U:0);
  function overlapsArcherScan(archer,unit,height) {
    const hull=arrowFixture(unit),rightFacing=fixtureFacing(unit)>0;
    const left=unit.x+(rightFacing?hull.left:-hull.right)*U;
    const right=unit.x+(rightFacing?hull.right:-hull.left)*U;
    const bottom=fixtureY(unit)+hull.bottom*U,top=fixtureY(unit)+hull.top*U;
    // Scanner.ComputeCorners uses an absolute lower edge of .5 world units.
    return right>=archer.x-5.5*U && left<=archer.x+5.5*U &&
      top>=(.5-.875)*U && bottom<=(archer.y||0)+height*U;
  }
  const ARROW_STEP=.02, HALF_LENGTH=.075, HALF_HEIGHT=.03125, CONTACT_RADIUS=.02;
  // The road's collider ends at .8675; character and wildlife pivots stand at .875.
  const ROAD_TOP=.8675-.875, INTACT_WALL=[0,.7,.5,.5,.4], ARROW_WALL_HP=[0,25,50,200,300];
  const spentBodies=new WeakMap();
  function hardBody(game,shot,x,y,vx,vy,angle){
    const world=new box2d.World(box2d.Vec2(0,-GRAVITY/U*(shot.gravityScale??1)));
    world.setContinuousPhysics(false);
    const halfWidth=game.state.width/(2*U)+1;
    world.createBody({position:box2d.Vec2(halfWidth-1,ROAD_TOP-.4375)}).createFixture(box2d.Box(halfWidth,.4375),{friction:.4});
    for(const wall of game.state.sites){
      if(wall.kind!=='wall' || !wall.level)continue;
      const points=arrowFixture(wall).points.map(([dx,dy])=>box2d.Vec2(dx*fixtureFacing(wall),dy));
      world.createBody({position:box2d.Vec2(wall.x/U,fixtureY(wall)/U)}).createFixture(box2d.Chain(points,true),{friction:0});
    }
    const body=world.createDynamicBody({position:box2d.Vec2(x/U,y/U),angle,angularDamping:.05});
    body.createFixture(box2d.Box(HALF_LENGTH,HALF_HEIGHT),{density:1,friction:.8,restitution:.2});
    body.setLinearVelocity(box2d.Vec2(vx/U,vy/U));body.setAngularVelocity(shot.spin||0);
    return body;
  }
  function advanceSpentBody(shot,body){
    body.getWorld().step(ARROW_STEP,8,3);
    const p=body.getPosition(),v=body.getLinearVelocity();
    shot.x=p.x*U;shot.y=p.y*U;shot.vx=v.x*U;shot.vy=v.y*U;
    shot.impactAngle=body.getAngle();shot.spin=body.getAngularVelocity();
  }
  // Unity's arrow collider is discrete. At each physics boundary the oriented
  // arrow box and a target polygon touch if their separation is at most the
  // combined collision radius. Test actual edges to preserve concave outlines.
  function arrowContact(shot,unit,originX,originY,cos,sin) {
    const hull=arrowFixture(unit),facing=fixtureFacing(unit);
    const x=(shot.x-originX)/U*facing,y=(shot.y-originY)/U;
    const hx=HALF_LENGTH*Math.abs(cos)+HALF_HEIGHT*Math.abs(sin)+CONTACT_RADIUS;
    const hy=HALF_LENGTH*Math.abs(sin)+HALF_HEIGHT*Math.abs(cos)+CONTACT_RADIUS;
    if(x<hull.left-hx || x>hull.right+hx || y<hull.bottom-hy || y>hull.top+hy)return false;
    let inside=false,prev=hull.points.at(-1);
    for(const next of hull.points){
      const [ax,ay]=prev,[bx,by]=next;prev=next;
      if((ay>y)!==(by>y) && x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
      const px=(ax-x)*facing,py=ay-y,qx=(bx-x)*facing,qy=by-y;
      const a=px*cos+py*sin,b=py*cos-px*sin,c=qx*cos+qy*sin,d=qy*cos-qx*sin;
      const dx=c-a,dy=d-b;
      if(Math.min(a,c)<=HALF_LENGTH && Math.max(a,c)>=-HALF_LENGTH &&
         Math.min(b,d)<=HALF_HEIGHT && Math.max(b,d)>=-HALF_HEIGHT &&
         Math.abs(a*dy-b*dx)<=HALF_LENGTH*Math.abs(dy)+HALF_HEIGHT*Math.abs(dx))return true;
      const ex=Math.max(0,Math.abs(a)-HALF_LENGTH),ey=Math.max(0,Math.abs(b)-HALF_HEIGHT);
      if(ex*ex+ey*ey<=CONTACT_RADIUS**2)return true;
      const len=dx*dx+dy*dy;
      if(!len)continue;
      for(const cx of [-HALF_LENGTH,HALF_LENGTH])for(const cy of [-HALF_HEIGHT,HALF_HEIGHT]){
        const along=Math.max(0,Math.min(1,((cx-a)*dx+(cy-b)*dy)/len));
        if((a+along*dx-cx)**2+(b+along*dy-cy)**2<=CONTACT_RADIUS**2)return true;
      }
    }
    return inside;
  }
  function advanceArrow(g,shot,dt,candidates,origins) {
    const carry=shot.physicsRemainder||0,total=carry+dt;
    const count=Math.floor((total+1e-9)/ARROW_STEP);
    shot.physicsRemainder=Math.max(0,total-count*ARROW_STEP);
    for(let i=1;i<=count;i++){
      if(shot.spent){
        if(shot.hardFlight){
          let body=spentBodies.get(shot);
          if(!body){body=hardBody(g,shot,shot.x,shot.y,shot.vx,shot.vy,shot.impactAngle);spentBodies.set(shot,body);}
          advanceSpentBody(shot,body);
        }
        shot.linger=Math.max(0,(shot.linger||0)-ARROW_STEP);
        continue;
      }
      const angle=shot.angle??Math.atan2(shot.vy,shot.vx),cos=Math.cos(angle),sin=Math.sin(angle);
      const ox=shot.x,oy=shot.y,ovx=shot.vx,ovy=shot.vy;
      shot.vy-=GRAVITY*(shot.gravityScale??1)*ARROW_STEP;
      shot.x+=shot.vx*ARROW_STEP;shot.y+=shot.vy*ARROW_STEP;shot.age+=ARROW_STEP;
      const ground=!shot.fallsInWater && shot.y/U<=ROAD_TOP+HALF_LENGTH*Math.abs(sin)+HALF_HEIGHT*Math.abs(cos)+CONTACT_RADIUS;
      const at=Math.min(1,(i*ARROW_STEP-carry)/dt);
      let target=null,first=Infinity;
      for(const unit of candidates){
        if(shot.fallsInWater)break;
        if(unit.hp<=0 || unit.invulnerable || unit.id===shot.owner)continue;
        const prior=origins?.get(unit.id);
        const x=prior?prior[0]+(unit.x-prior[0])*at:unit.x;
        const y=prior?prior[1]+(fixtureY(unit)-prior[1])*at:fixtureY(unit);
        // An exposed hurtbox can receive the last near-ground step. A fixture
        // buried beneath the road's contact skin loses the contact to Ground.
        if(ground && y/U+arrowFixture(unit).top<=ROAD_TOP+CONTACT_RADIUS)continue;
        if(!arrowContact(shot,unit,x,y,cos,sin))continue;
        const along=(x-shot.x)*cos+(y-shot.y)*sin;
        if(along<first){first=along;target=unit;}
      }
      if(target || ground){
        const wall=target?.kind==='wall',portal=target?.kind==='portal';
        const solid=wall || !target;
        // Wall.isIntact uses the unblessed prefab HP, even if repairs have
        // raised its current cap. Only intact walls draw a random value.
        const bounce=wall && target.hp>=(target.initialHitPoints??ARROW_WALL_HP[target.level])*INTACT_WALL[target.level] && g.random()<.5;
        shot.spent=true;shot.impactAngle=angle;shot.linger=solid||portal?2:.2;
        if(target){
          if(!wall)hit(g,target,shot.damage,shot.sourceX??ox);
          shot.hitIds.push(target.id);
        }
        let body;
        if(solid){
          body=hardBody(g,shot,ox,oy,ovx,ovy,angle);
          advanceSpentBody(shot,body);
        }else if(portal){
          body=hardBody(g,shot,shot.x,shot.y,shot.vx*.3,shot.vy*.3,angle);
          shot.vx*=.3;shot.vy*=.3;
          shot.spin=(g.random()-.5)*.1*body.getMass()/body.getInertia();
          body.setAngularVelocity(shot.spin);
        }
        if(bounce||portal){shot.hardFlight=true;spentBodies.set(shot,body);}
        else{shot.vx=0;shot.vy=0;shot.spin=0;}
      }else if((shot.fallsInWater && shot.y<=0) || shot.x<0 || shot.x>g.state.width)shot.spent=true;
      shot.angle=Math.atan2(shot.vy,shot.vx);
    }
  }
  // Earliest intersection of the swept missile segment with the target's box.
  function impact(oldX, oldY, x, y, unit, pad) {
    const [w,low,high]=targetBox(unit);
    let first=0, last=1;
    for (const [origin,end,min,max] of [[oldX,x,unit.x-w-pad,unit.x+w+pad],[oldY,y,low-pad,high+pad]]) {
      const speed=end-origin;
      if (Math.abs(speed)<1e-8) {if (origin<min || origin>max) return null;continue;}
      const a=(min-origin)/speed, b=(max-origin)/speed;
      first=Math.max(first,Math.min(a,b));last=Math.min(last,Math.max(a,b));
      if (first>last) return null;
    }
    return first;
  }
  function arrowVelocity(game,x,y,target) {
    const hull=arrowFixture(target);
    let dx=target.x+.5*(hull.left+hull.right)*U*fixtureFacing(target)-x;
    if (Math.abs(dx)>4*U) dx+=Math.min(.75*U,(target.vx||0)*.5);
    const dy=fixtureY(target)+.5*(hull.top+hull.bottom)*U-y, force=8.5*U, speed2=force*force;
    const discriminant=speed2*speed2-GRAVITY*(GRAVITY*dx*dx+2*dy*speed2);
    if (Math.abs(dx)<.01) return {vx:0,vy:Math.sign(dy||1)*force};
    if (discriminant<0) return {vx:Math.sign(dx)*force*Math.SQRT1_2,vy:force*Math.SQRT1_2};
    const root=Math.sqrt(discriminant);
    const arc=rise=>{
      const slope=(speed2+rise*root)/(GRAVITY*Math.abs(dx));
      const forward=force/Math.hypot(1,slope);
      return {vx:Math.sign(dx)*forward,vy:forward*slope};
    };
    const lower=arc(-1);
    const blocked=game.state.sites.some(wall=>{
      if (wall.kind!=='wall' || !wall.level) return false;
      const t=(wall.x-x)/lower.vx;
      if (t<=0 || t>=dx/lower.vx) return false;
      return y+lower.vy*t-.5*GRAVITY*t*t<=fixtureY(wall)+arrowFixture(wall).top*U;
    });
    return blocked?arc(1):lower;
  }
  function arcReaches(dx,dy) {
    const speed2=(8.5*U)**2;
    return speed2*speed2>=GRAVITY*(GRAVITY*dx*dx+2*dy*speed2);
  }
  const gateLists=new WeakMap();
  function combatGates(s){
    let cache=gateLists.get(s.sites);
    if(!cache || cache.length!==s.sites.length){
      cache={length:s.sites.length,gates:s.sites.filter(b=>b.kind==='portal' && !b.outerSpawner)};
      gateLists.set(s.sites,cache);
    }
    return cache.gates;
  }
  function knightSword(game,p,dt) {
    const s=game.state;
    if(!p.slash){
      if(p.timer>0)return;
      const dir=p.dir||p.side||1;
      const viable=t=>{
        if(t.hp<=0 || (t.kind==='portal' && (!t.level || t.outerSpawner)))return false;
        const [half,low,high]=targetBox(t),ahead=(t.x-p.x)*dir;
        return ahead+half>=0 && ahead-half<=.4*U && low<=U && high>=0;
      };
      let nearest=null,distance=Infinity;
      for(const t of s.enemies.concat(combatGates(s))){
        const d=Math.abs(t.x-p.x);if(d<distance && viable(t)){nearest=t;distance=d;}
      }
      if(!nearest)return;
      p.dir=Math.sign(nearest.x-p.x)||dir;p.timer=1.2;
      p.slash={age:0,dir:p.dir,x:null,hit:[]};
    }
    const swing=p.slash;
    swing.age+=dt;p.action='attack';
    if(swing.age<1/15)return;
    if(swing.age<=1/3+1e-8){
      swing.x??=p.x;
      for(const t of s.enemies.concat(combatGates(s))){
        if(t.hp<=0 || (t.kind==='portal' && (!t.level || t.outerSpawner)) || swing.hit.includes(t.id))continue;
        const [half,low,high]=targetBox(t),ahead=(t.x-swing.x)*swing.dir;
        if(ahead+half<-.1*U || ahead-half>.5*U || low>.9*U || high<0)continue;
        swing.hit.push(t.id);hit(game,t,6,swing.x);
      }
    }else if(swing.age>=1/3+.4)delete p.slash;
  }
  function attachClassicCombat(ClassicGame) {
    const proto=ClassicGame.prototype;
    if (proto.classicCombat) return;
    proto.classicCombat=true;
    // The pack mule is visual only. Follow the moving trader on its own
    // clock: it waits while he crosses it instead of jumping on a turn.
    proto.followMerchant=function(p,dt) {
      let m=p.mule;
      if(!Number.isFinite(m?.x) || !Number.isFinite(m.vx) || !(Math.abs(m.fieldStep)<.021))
        m=p.mule={x:p.x+U,vx:0,dir:-1,fieldStep:0};
      m.goal=p.x-Math.sign(p.x-m.x)*.5*U;
      groundWalkerStep(m,dt,.65,Math.abs(p.x-m.x)<=.5625*U);
      m.action=Math.abs(m.vx)>1?'walk':'idle';
      m.unpacked=Boolean(p.returnAt || p.returning || p.unpacked);
    };
    proto.startWildlifeScan=function(p) {
      const now=Math.fround(this.state.elapsed);
      p.enemyScan={last:Math.fround(now-Math.fround(this.random()*.5)),members:[]};
      p.wildlifeScan={last:Math.fround(now-Math.fround(this.random())),members:[]};
      p.coinScan={last:Math.fround(now-Math.fround(this.random())),members:[]};
    };
    proto.archerEnemyTarget=function(p,observer,shooting) {
      const s=this.state,now=Math.fround(s.elapsed);
      const cache=p.enemyScan??={last:Math.fround(now-Math.fround(this.random()*.5)),members:[]};
      const gates=combatGates(s);
      if(now>=Math.fround(cache.last+.5)){
        cache.last=now;cache.members=[];
        for(const list of [s.enemies,gates]){
          for(const unit of list){
            if(cache.members.length===12)break;
            if(unit.hp>0 && (unit.kind!=='portal' || unit.level) && overlapsArcherScan(observer,unit,6))
              cache.members.push(unit.id);
          }
        }
      }
      let target=null,count=0,nearest=Infinity;
      for(let index=0;index<cache.members.length;index++){
        const id=cache.members[index];
        if(id==null)continue;
        const unit=s.enemies.find(e=>e.id===id)||gates.find(b=>b.id===id && b.level);
        if(!unit)continue;
        cache.members[count++]=id;
        const dx=unit.x-observer.x;
        if(shooting){
          // The original enumeration writes its compacted entry, then clears the
          // source slot even when the two indices coincide. The next query sees that hole.
          cache.members[index]=null;
          if(unit.hp>(target?.hp||0) && arcReaches(dx,fixtureY(unit)-(observer.y||0)))target=unit;
        }else if(Math.abs(dx)<nearest){target=unit;nearest=Math.abs(dx);}
      }
      cache.members.length=count;
      return target;
    };
    proto.archerHuntCoin=function(p) {
      if(p.held>=12)return null;
      const s=this.state,now=Math.fround(s.elapsed);
      // Older saves have no cache. Rebuild it on the first completed hunt.
      const cache=p.coinScan??={last:now-1,members:[]};
      if(now>=Math.fround(cache.last+1)){
        cache.last=now;cache.members=[];
        for(const coin of s.coins){
          if(coin.taken || Math.abs(coin.x-p.x)>(6+.125)*U ||
             coin.y>(p.y||0)+U || coin.y+(.3125+.875)*U<.5*U)continue;
          cache.members.push(coin.poolSlot??=this.borrowCoinSlot());
          if(cache.members.length===12)break;
        }
      }
      let count=0,nearest=null,gap=Infinity;
      for(const slot of cache.members){
        const x=this.coinSlotX(slot);
        if(x==null)continue;
        cache.members[count++]=slot;
        const dx=Math.abs(x-p.x);
        if(dx<gap){nearest=slot;gap=dx;}
      }
      cache.members.length=count;
      const coin=s.coins.find(c=>c.poolSlot===nearest && !c.taken);
      // A nearer ordinary or already claimed coin obscures a farther hunting drop.
      return coin?.hunt && !coin.claim && !coin.friendlyClaimedByRider ? coin : null;
    };
    proto.closestWildlife=function(p) {
      const now=Math.fround(this.state.elapsed),animals=this.state.animals;
      const cache=p.wildlifeScan??={last:Math.fround(now-Math.fround(this.random())),members:[]};
      if(now>=Math.fround(cache.last+1)){
        cache.last=now;cache.members=[];
        for(const animal of animals){
          if(overlapsArcherScan(p,animal,4))cache.members.push(animal.id);
          if(cache.members.length===12)break;
        }
      }
      // A refreshed list keeps its members, but compares their current positions
      // on each eligible call. Native GetClosest also compacts destroyed members.
      let count=0,best=null,gap=Infinity;
      for(const id of cache.members){
        const animal=animals.find(a=>a.id===id);
        if(!animal)continue;
        cache.members[count++]=id;
        const dx=Math.abs(animal.x-p.x);
        if(dx<gap){gap=dx;best=animal;}
      }
      cache.members.length=count;
      return best;
    };
    proto.restartTrollChasesAfterMenuLoad=function() {
      for(const enemy of this.state.enemies) {
        if (big(enemy) || airborne(enemy) || enemy.hp<=0) continue;
        if(carryingSpoils(enemy)){
          delete enemy.lootExit;
        }else{
          if(enemy.loot || enemy.flee || enemy.charging || (enemy.action && enemy.action!=='walk'))continue;
        }
        startRaiderMarch(this,enemy);
        enemy.vx=0;
        delete enemy.speedLimit;
      }
    };
    proto.startRaiderMarch=function(enemy){startRaiderMarch(this,enemy);};
    proto.advanceStunShove=function(p){
      const shove=p.shove;
      let path=shovePaths.get(shove);
      if(!path){path=shovePath(shove.vx,shove.vy);shovePaths.set(shove,path);}
      const frame=Math.floor((p.stunDuration-p.invulnerable+1e-9)/shoveStep);
      const pose=path[Math.min(frame,path.length-1)];
      p.x=shove.start+pose.x;
      shove.lift=pose.y;
      shove.groundedAt=path.groundedAt;
      p.goal=p.x;
      if(frame>=path.length-1)delete p.shove;
    };
    proto.advanceLooseBows=function(dt){
      for(const tool of this.state.tools){
        const shot=tool.flight;
        if(!shot || shot.settled)continue;
        const poses=bowPath(shot);
        shot.age+=dt;
        const tick=Math.min(poses.length-1,Math.floor((shot.age+1e-9)/.02)),pose=poses[tick];
        tool.x=shot.x+pose.x;tool.y=pose.y;tool.angle=pose.angle;
        if(tick===poses.length-1)shot.settled=true;
      }
    };
    proto.touchesLooseBow=function(person,tool){
      return bowTouches(tool,person.x,.0075+.32,.165,.32);
    };
    proto.chaseLooseBow=function(p,tool,dt){
      // Mover reaches GrabTool after the first movement following recovery.
      p.bowStep=(p.bowStep||0)+dt;p.goal=tool.x;
      while(p.bowStep+1e-9>=.02){
        p.bowStep=Math.max(0,p.bowStep-.02);
        const goal=p.leaveStun?this.center:tool.x,delta=(goal-p.x)/U;
        const speed=p.leaveStun?.6:1.4;
        delete p.leaveStun;
        const desired=Math.abs(delta)<=1/16?0:speed*(.5+.5*Math.min(1,2*Math.abs(delta)));
        p.vx=Math.sign(delta)*Math.max(0,desired-.12)/1.02*U;
        if(p.vx)p.dir=Math.sign(p.vx);
        p.x+=p.vx*.02;
      }
      return Math.abs(p.x-tool.x);
    };
    const tick=proto.tick;
    proto.tick=function(dt,input,tenderFrame=dt,rideFrame=dt) {
      const s=this.state;
      if (s.crown?.landed===false) {
        s.crownTimeScale=Math.max(.3,(s.crownTimeScale??1)-1.4*dt);
      } else if (s.crownTimeScale<1) {
        s.crownTimeScale=Math.min(1,s.crownTimeScale+3.5*dt);
      }
      const scale=s.crownTimeScale??1;
      tick.call(this,dt*scale,input,tenderFrame*scale,rideFrame*scale);
    };
    proto.marchPerson=function(p,dt) {
      const s=this.state;
      if(p.role==='knight' && p.rallyAt!=null){
        if(s.elapsed-p.rallyAt<1){p.vx=0;return 0;}
        delete p.rallyAt;
      }
      if(p.role==='archer' && p.station){
        const post=towerPosts.assigned(s,p);
        if(post){
          if(atTower(p))return 0;
          const paused=Boolean(p.aim||p.volley);
          if(p.guardState==='queued'){
            const oldSpeed=p.coinFollow!=null?1.6:p.fieldOrder?.speed??.65;
            groundWalkerStep(p,dt,oldSpeed,paused||p.fieldOrder?.arrived);
            delete p.fieldOrder;delete p.huntTarget;
            const coin=s.coins.find(c=>c.id===p.coinId);
            if(coin?.claim===p.id)delete coin.claim;
            p.coinId=null;delete p.coinFollow;delete p.coinReached;
            p.guardState='running';p.goal=post.x;
            return Math.abs(p.goal-p.x);
          }
          p.goal=post.x;
          return groundWalkerStep(p,dt,1.6,paused,()=>towerPosts.enter(s,p,post));
        }
      }
      if(freeHunter(p)){
        if(p.archerFlee && s.elapsed>=p.archerFlee.until)delete p.archerFlee;
        if(!p.archerFlee){
          const edge=this.ensureWallBorders().outer;
          const outside=p.x<=edge[-1] || p.x>=edge[1];
          const enemy=outside && this.archerEnemyTarget(p,p,false);
          if(enemy && Math.abs(enemy.x-p.x)<4*U){
            p.archerFlee={until:s.elapsed+2,dir:p.x<this.center?1:-1};
            const coin=s.coins.find(c=>c.id===p.coinId);
            if(coin?.claim===p.id)delete coin.claim;
            p.coinId=null;delete p.coinFollow;delete p.coinReached;delete p.fieldOrder;
          }
        }
        if(p.archerFlee){
          // Mover.SetSpeed continues toward the camp throughout the two-second wait.
          p.goal=p.x+p.archerFlee.dir*4*U;
          return groundWalkerStep(p,dt,1.6,Boolean(p.aim||p.volley));
        }
        if(p.fieldOrder && p.coinFollow==null){
          // FixedUpdate moves toward the old goal before this frame's
          // patrol transition. A claimed coin changes motion next frame.
          const distance=groundWalkerStep(p,dt,p.fieldOrder.speed??.65,Boolean(p.aim||p.volley));
          this.planFieldArcher(p);
          return distance;
        }
      }
      if ((p.aim || p.volley) && p.role==='archer') {
        if(!p.station && freeHunter(p))return groundWalkerStep(p,dt,0,true);
        p.vx=0;return Math.abs(p.goal-p.x);
      }
      const beggar=p.role==='vagrant', knight=p.role==='knight';
      if(p.role==='citizen')return groundWalkerStep(p,dt,p.task || p.peasantOrder?.fleeUntil?1.4:.6,Boolean(p.peasantOrder?.restUntil));
      if(knight && (p.blockUntil>s.elapsed || p.slash?.age<.5)){p.vx=0;return Math.abs(p.goal-p.x);}
      if(p.role==='archer' && p.knightId){
        const leader=s.people.find(r=>r.id===p.knightId && r.role==='knight' && !r.captured);
        if(leader)p.goal=leader.x-(leader.dir||leader.side)*(p.followGap??U);
      }
      if(p.coinFollow!=null){
        if(!p.station && freeHunter(p) && (p.fieldStep||0)+dt<.02-1e-8)
          return groundWalkerStep(p,dt,0,true);
        const x=this.coinSlotX(p.coinFollow);
        if(!p.station && freeHunter(p) && !p.coinReached && x!=null){
          p.goal=x;
          return groundWalkerStep(p,dt,1.6,false);
        }
        const previous=s.coins.find(c=>c.id===p.coinId);
        if(previous?.claim===p.id)delete previous.claim;
        p.coinId=null;delete p.coinFollow;delete p.coinReached;
      }
      let loot=null;
      if(beggar || (knight && s.phase!=='night' && p.party===null))
        loot=closest(s.coins,p.x,c=>!c.friendlyClaimedByRider && canTakeCoin(p,c),(beggar?4:7)*U);
      if (p.coinId && p.coinId!==loot?.id) {
        const old=s.coins.find(c=>c.id===p.coinId);
        if (old?.claim===p.id) delete old.claim;
        p.coinId=null;
        if (beggar) p.goal=p.home;
      }
      if (loot) {
        p.goal=loot.x;p.coinId=loot.id;loot.claim=p.id;
        if(beggar){p.wandering=false;delete p.finishedWander;delete p.wanderRestUntil;p.wanderAt=s.elapsed+.3;}
      }
      if(beggar && !loot){
        this.planVagrant(p);
        const distance=groundWalkerStep(p,dt,.4,false);
        return p.wandering?distance:0;
      }
      const threatened=!p.station && !p.knightId && p.party===null && !['knight','citizen','vagrant','archer'].includes(p.role) &&
        closest(s.enemies,p.x,e=>e.hp>0 && !e.flee && !e.loot,4*U);
      const fieldSide=p.x<this.center?-1:1;
      const border=threatened?this.ensureWallBorders().outer[fieldSide]:null;
      if (threatened && (p.x-border)*fieldSide>0)p.goal=border-fieldSide*35;
      if(!p.station && freeHunter(p)){
        if(!p.fieldOrder)this.planFieldArcher(p);
        return groundWalkerStep(p,dt,p.fieldOrder.speed,false);
      }
      const walkSpeed=beggar?.4:knight?.6:.65;
      const runSpeed=beggar?.95:p.role==='archer'?1.6:p.role==='farmer'?1:1.4;
      const headingToStation=p.party!=null || !!p.knightId || (knight && p.knightState==='guard');
      const toWork=p.role==='builder' && p.task;
      const rushHome=p.role==='farmer' && p.rushHome;
      if(p.role==='builder'){
        const distance=Math.abs(p.goal-p.x)/U;
        if(p.builderPhysicsGoal!==p.goal){p.builderPhysicsGoal=p.goal;p.builderAtGoal=false;}
        if(distance<=1/16)p.builderAtGoal=true;
        const dir=Math.sign(p.goal-p.x);
        const desired=p.builderAtGoal?0:dir*(p.workStage==='walking' || threatened?runSpeed:walkSpeed)*(.5+.5*Math.min(1,2*distance));
        let velocity=(p.vx||0)/U;
        if(desired>0 && velocity<desired || desired<0 && velocity>desired)velocity=desired;
        // Box2D applies contact friction (gravity 15, coefficient .4) and drag
        // (1/s) at 50 Hz, including the residual roll after Mover lets go.
        velocity=Math.sign(velocity)*Math.max(0,Math.abs(velocity)-6*dt)/(1+dt);
        p.vx=velocity*U;p.x+=p.vx*dt;
        if(desired)p.dir=dir;
        return p.builderAtGoal?0:distance*U;
      }
      let speed=threatened || headingToStation || toWork || rushHome || (beggar && loot) ? runSpeed:walkSpeed;
      const formation=knight || p.role==='archer' && p.knightId;
      if(formation){
        const gap=Math.abs(p.goal-p.x)/U;
        speed=gap<=1/16?0:speed*(.5+.5*Math.min(1,2*gap));
      }
      const distance=speed?move(p,p.goal,speed*U,dt):Math.abs(p.goal-p.x);
      if(!speed)p.vx=0;
      if(knight && p.knightState==='guard' && distance<=U/16)p.dir=p.side;
      return distance;
    };
    proto.duckFromRaider=function(p){
      const s=this.state;
      const inScan=e=>e.hp>0 && (e.y||0)/U<1.5 && Math.abs(e.x-p.x)<=5*U;
      if(p.duckScanAt==null){
        if(!s.enemies.some(inScan))return false;
        const born=p.bornAt??0;
        p.duckScanAt=born+Math.floor(s.elapsed-born)+1;
      }
      if(s.elapsed+1e-8>=p.duckScanAt){
        if(!s.enemies.some(inScan)){delete p.duckScanAt;delete p.ducking;return false;}
        p.duckScanAt=s.elapsed+1;
        if(!p.ducking){p.wandering=false;delete p.wanderRestUntil;}
        p.ducking=true;
      }
      if(!p.ducking)return false;
      p.goal=p.x;p.vx=0;p.action='duck';
      return true;
    };
    proto.collectForPerson=function(p) {
      if (p.role!=='knight' && p.role!=='archer' && p.role!=='vagrant') return;
      for(const c of this.state.coins) {
        if(!canTakeCoin(p,c,false) || !fieldCoins.reachesPerson(c,p))continue;
        this.receiveResidentCoin(c,p);
        if(p.role==='vagrant') {
          this.replaceResidentRole(p,'citizen');p.goal=this.center;p.task=null;p.coinId=null;
          this.noteTutorial?.('recruits');
          this.say('游民收下了金币，正前往王国的营地。');
          return;
        }
      }
    };
    proto.soldierTick=function(p,distance,dt) {
      const s=this.state;
      if (p.role!=='archer' && p.role!=='knight') return;
      if(p.role==='knight'){
        knightSword(this,p,dt);
        if(p.blockUntil>s.elapsed)p.action='block';
        return;
      }
      const readyTarget=type=>type && type.hp>0 && !type.captured;
      if (p.aim) {
        p.action='attack'; p.aim.remaining-=dt;
        if (p.aim.remaining>0) return;
        const a=p.aim; p.aim=null;
        // Both branches of Shoot trigger the release pose, even if the quarry
        // vanished during the draw. AI cooldowns alone don't trigger it.
        p.bowReleasedAt=s.elapsed;
        const target=s.enemies.find(i=>i.id===a.target) || s.animals.find(i=>i.id===a.target) || s.sites.find(i=>i.id===a.target);
        if (readyTarget(target)) {
          // Shoot fixes the bow hand's side when the draw begins. The quarry
          // may cross the archer before the arrow leaves that hand.
          const facing=a.direction??p.dir??1;
          const origin=towerPosts.position(s,p);
          const shooterX=origin?.x??p.x;
          const height=origin?origin.y+.4*U:standingArrowHeight;
          const shot=this.launch(shooterX+facing*.15*U,height,target,'arrow',a.perfect?2:1,p.id,a.perfect,shooterX);
          if(shot)p.dir=shot.vx>0?1:-1;
          p.timer=1.3;
          p.volley={target:target.id,left:a.left-1};
        } else {p.volley=null;p.timer=p.knightId?1.3:.3;}
        return;
      }
      if (p.timer>0) return;
      const origin=towerPosts.position(s,p);
      const shooter=origin||p;
      const height=origin?origin.y+.4*U:standingArrowHeight;
      let target;
      if (p.volley) {
        if(p.volley.left>0)target=[...s.enemies,...s.animals,...s.sites].find(o=>o.id===p.volley.target && o.hp>0);
        // A spent volley and a volley whose target died both release the mover
        // and finish the shoot cooldown before the next target can be chosen.
        if(!target){p.volley=null;p.timer=p.knightId?1.3:.3;return;}
      }
      if(!target)target=this.archerEnemyTarget(p,shooter,true);
      if (!target && freeHunter(p) && !p.archerFlee && s.time>=0 && s.time<16.5/24){
        const seen=this.closestWildlife(p);
        if(seen && seen.hp>0){
          p.huntTarget=seen.id;
          // The wildlife check uses the two body pivots. The hand offset is used when releasing the arrow.
          if(arcReaches(seen.x-p.x,(seen.y||0)-(p.y||0)))target=seen;
        }
      }
      if (!target) return;
      p.dir=target.x>shooter.x?1:-1; p.action='attack';
      const perfect=s.blessing.archerStatue>0 && this.random()<.99;
      p.aim={target:target.id,height,direction:p.dir,perfect,remaining:perfect ? .4 / 3 : .4,left:p.volley?.left??2};
    };
    proto.launch=function(x,y,target,kind,damage,owner,perfect=false,sourceX=x) {
      const stone=kind==='stone', enemyRock=kind==='hostileStone';
      const boulder=stone || enemyRock;
      if (kind==='blade') {hit(this,target,damage);return;}
      let vx,vy;
      if (stone) {
        const dir=Math.sign(target.x-x)||1, speed=(7+2*this.random())*U/Math.hypot(1,1.5);
        vx=dir*speed;vy=1.5*speed;
      } else if (enemyRock) {
        const thrower=this.state.enemies.find(e=>e.id===owner);
        const force=thrower?.kind==='ogre'?7+this.random():4+3*this.random();
        vx=(thrower?.dir||Math.sign(target.x-x)||1)*force*U;vy=force*U;
      } else {
        const v=arrowVelocity(this,x,y,target), drift=perfect?1:.8+.4*this.random();
        vx=v.vx*drift;vy=v.vy*drift;
      }
      const shot={id:this.id(),kind,owner,target:target.id,x,y,vx,vy,sourceX,
        age:0,damage:boulder?15:damage,perfect,fallsInWater:!boulder && !perfect && this.random()<.1,hitIds:[]};
      this.state.shots.push(shot);
      return shot;
    };
    proto.shotTick=function(dt) {
      const s=this.state;
      const arrows=s.shots.some(p=>p.kind==='arrow' && !p.spent);
      const targets=arrows?[...s.enemies,...s.animals,...s.sites.filter(b=>b.level && (b.kind==='wall' || (b.kind==='portal' && !b.outerSpawner)))]:[];
      for (const shot of s.shots) {
        // Resume an in-flight projectile from an earlier learning-edition save.
        if (!Number.isFinite(shot.vx)) {
          const remaining=Math.max(.05,(shot.duration??.3)-(shot.age??0));
          shot.vx=((shot.endX??shot.x)-shot.x)/remaining;
          shot.vy=((shot.endY??0)-shot.y)/remaining+GRAVITY*remaining/2;
          shot.hitIds=[];shot.age=0;
        }
        if(shot.kind==='arrow'){
          advanceArrow(this,shot,dt,targets,this.arrowOrigins);
          continue;
        }
        const ox=shot.x,oy=shot.y;
        shot.x+=shot.vx*dt;shot.y+=shot.vy*dt-.5*GRAVITY*dt*dt;shot.vy-=GRAVITY*dt;shot.age+=dt;
        const rock=shot.kind==='stone' || shot.kind==='hostileStone';
        const hostile=shot.kind==='hostileStone';
        let candidates=[];
        if (rock && shot.age>=.3 && !(hostile && shot.hitIds.length>=5)) {
          const residents=s.people.filter(p=>!p.captured && p.role!=='merchant' && p.role!=='vagrant');
          candidates=[...s.enemies,...s.animals,...residents];
          if (hostile) candidates.push(s.player,...s.sites.filter(b=>b.kind==='wall' && b.level));
        }
        const contacts=[];
        for (const candidate of candidates) {
          if (candidate.hp<=0 || shot.hitIds.includes(candidate.id??'monarch')) continue;
          if (candidate.id===shot.owner) continue;
          const at=impact(ox,oy,shot.x,shot.y,candidate,.15625*U);
          if (at!==null) contacts.push({at,candidate});
        }
        contacts.sort((a,b)=>a.at-b.at);
        for (const {candidate} of contacts) {
          if (shot.spent) break;
          if (candidate.role || candidate===s.player) hitPerson(this,candidate,shot.damage,Math.sign(shot.vx));
          else if (candidate.kind==='wall') {
            if(hostile){
              candidate.hp-=shot.damage;
              this.wallsChanged();
              if(candidate.hp<=0)breakWall(this,candidate);
            }
          } else if (!(hostile && (candidate.kind==='floater' || candidate.kind==='breeder'))) {
            hit(this,candidate,shot.damage,shot.sourceX??ox);
          }
          shot.hitIds.push(candidate.id??'monarch');
          if (!rock || candidate.kind==='breeder') shot.spent=true;
          if (hostile && shot.hitIds.length>=5) break;
        }
        if (shot.y<=0 && rock && !shot.spent && !hostile) {
          if (!shot.bounced) {
            const damping=.7+.3*this.random();
            shot.y=1;shot.vx*=damping;shot.vy=Math.abs(shot.vy)*.5*damping;shot.bounced=true;
          } else if (this.random()<.5) (s.looseStones??=[]).push({x:shot.x,age:0,variant:shot.variant??shot.id%2});
        }
        if (shot.y<=0 || shot.age>5 || shot.x<0 || shot.x>s.width) shot.spent=true;
      }
      this.arrowOrigins=null;
      s.shots=s.shots.filter(p=>!p.spent || p.linger>1e-8);
      s.animals=s.animals.filter(a=>a.hp>0);
      for(const e of s.enemies)if(e.hp<=0)this.recycleCoinSlot(e,'carriedCoinSlot');
      s.enemies=s.enemies.filter(e=>e.hp>0);
      if (s.looseStones) s.looseStones=s.looseStones.filter(r=>!r.taken);
    };
    const originalCoinTick=proto.coinTick;
    proto.coinTick=function(dt) {
      const crown=this.state.crown;
      crownPhysics.returnToHead(this,dt);
      if(crown)crownPhysics.advance(crown,dt);
      this.state.coins=this.state.coins.filter(c=>{
        if(c.waterBound && c.age>.25 && c.vy<0){
          this.recycleCoinSlot(c);return false;
        }
        return !c.taken;
      });
      // Falling coins bound for the water have no collectible part of their trajectory.
      for (const c of this.state.coins) {
        if (c.waterBound) c.lock=2;
        if(c.claimUntil!==undefined && this.state.elapsed>=c.claimUntil){delete c.claim;delete c.claimUntil;}
        if(c.claim && !this.state.people.some(p=>p.id===c.claim && !p.captured &&
            (p.role==='archer' && c.claimUntil!==undefined || canTakeCoin(p,c))))delete c.claim;
      }
      originalCoinTick.call(this,dt);
    };
    const basePlan=proto.plan;
    proto.plan=function() {
      basePlan.call(this);
      const s=this.state;
      const assigned=new Set();
      for(const engine of s.sites.filter(b=>b.kind==='catapult' && b.level)){
        const threat=closest(s.enemies,engine.unitX,e=>e.hp>0 && !e.flee && !e.loot && !airborne(e),12*U);
        const working=(engine.wind||0)<1 || !reach(engine.unitX,this.front(engine.side)-engine.side*2.5*U,3);
        const retained=working || threat ? new Set(engine.crew) : new Set();
        const available=s.people.filter(p=>{
          if (p.role!=='builder' || p.captured || assigned.has(p.id)) return false;
          if (!p.task || retained.has(p.id)) return true;
          const job=s.sites.find(b=>b.id===p.task);
          return threat && job?.kind==='wall' && !job.build && reach(engine.unitX,p.x,6*U);
        });
        available.sort((a,b)=>Number(retained.has(b.id))-Number(retained.has(a.id)) ||
          Math.abs(a.x-engine.unitX)-Math.abs(b.x-engine.unitX));
        engine.crew=available.slice(0,2).map(p=>p.id);
        engine.crew.forEach((id,i)=>{
          const p=available[i];assigned.add(id);p.task=null;p.goal=engine.unitX+(i?-7:7);
        });
      }
    };
    proto.siegeTick=function(dt) {
      for(const b of this.state.sites){
        if(b.kind!=='catapult' || !b.level)continue;
        let remaining=dt;
        if(!b.firing){
          const crew=this.state.people.filter(p=>b.crew?.includes(p.id) && p.role==='builder' && !p.captured && reach(p.x,b.unitX,30));
          const front=this.front(b.side)-b.side*2.5*U;
          if(!reach(b.unitX,front,3)){
            b.wind=0;delete b.crankBase;
            for(const worker of crew){worker.action='push';worker.dir=Math.sign(front-b.unitX);}
            b.unitX+=Math.sign(front-b.unitX)*Math.min(Math.abs(front-b.unitX),crew.length*.15*U*dt);
            continue;
          }
          const wind=b.wind||0;
          if(wind<1){
            if(!crew.length)continue;
            for(const worker of crew)worker.action='work';
            const rate=crew.length*.1/.7;
            remaining=Math.max(0,dt-(1-wind)/rate);
            b.wind=Math.min(1,wind+rate*dt);
            if(b.wind<1)continue;
          }
          const enemy=closest(this.state.enemies,b.unitX,e=>e.hp>0 && !airborne(e) && (e.x-b.unitX)*b.side>=2.5*U,7.5*U);
          if(!enemy)continue;
          b.firing={age:0,target:enemy.id};
          if(wind>=1)remaining=0;
        }
        const shot=b.firing;
        shot.age+=remaining;
        if(!shot.released && shot.age+1e-9>=.15){
          // The event at tick 9/60 reads the last evaluated spoon transform.
          // At the simulation's 30 Hz this is tick eight, confirmed at release.
          const angle=31.674*Math.PI/180;
          const x=b.unitX+b.side*(.1875-.84375*Math.sin(angle))*U;
          const y=(.1875+.84375*Math.cos(angle))*U;
          const stone=this.launch(x,y,{id:shot.target,x:x+b.side*U},'stone',15,b.id);
          stone.variant=b.loadedStone??(b.id&1);
          shot.released=true;
        }
        if(shot.age+1e-9>=70/60){
          b.crankBase=14.101;b.wind=b.crankBase/68;b.loadedStone=1-(b.loadedStone??(b.id&1));
          delete b.firing;
        }
      }
    };
    proto.enemyTick=function(dt){
      if(this.state.shots.some(p=>p.kind==='arrow' && !p.spent)){
        this.arrowOrigins=new Map(this.state.enemies.map(unit=>[unit.id,[unit.x,fixtureY(unit)]]));
      }
      enemyTick.call(this,dt);
    };
    proto.orderDefeatRetreat=function() {
      const s=this.state;
      for(const enemy of s.enemies)if(enemy.hp>0)enemy.shouldRetreat=true;
      s.defeatRetreatOrdered=true;
    };
  }
  function breakWall(game,wall) {
    wall.wreckLevel=wall.level;wall.hp=0;wall.level=0;wall.build=0;wall.paid=0;
    game.wallsChanged();
  }
  function flyHeight(e,dt,altitude){
    // Native Squid checks projected altitude each Update and applies lift at 50 Hz.
    const motion=e.flight??={vy:0,step:0,lift:0,wait:0,clip:'move',age:0};
    motion.wait=Math.max(0,motion.wait-dt);
    motion.step+=dt;
    while(motion.step>=.02-1e-8){
      motion.step-=.02;
      const force=motion.lift>1e-8?8:0;
      motion.lift=Math.max(0,motion.lift-.02);
      motion.vy=(motion.vy+(force-4.5)*.02)/1.01;
      e.y+=motion.vy*U*.02;
      if(e.y<(.58-.875)*U){e.y=(.58-.875)*U;motion.vy=Math.max(0,motion.vy);}
    }
    if(motion.wait<=1e-8 && .875+e.y/U+.5*motion.vy<altitude){
      motion.lift=.6;motion.wait=1;
    }
    const previousAge=motion.age;
    motion.age+=dt;
    function pose(clip){motion.clip=clip;motion.age=0;delete motion.fromMove;}
    if(motion.clip==='attack'){if(motion.age+1e-8>=.75)pose('move');return;}
    if(motion.clip==='dive_out'){if(motion.age+1e-8>=.375)pose('move');return;}
    if(motion.clip==='dive_in'){
      if(motion.age+1e-8>=1/3 && motion.vy>-.3)pose('dive_out');
      return;
    }
    // The one-second Move loop can enter its 0.25-second blend only at its 75% exit.
    if(Math.floor(previousAge-.75+1e-8)<Math.floor(motion.age-.75+1e-8) && motion.vy<-.3){
      const from=motion.age;pose('dive_in');motion.fromMove=from;
    }
  }
  function fly(game,e,dt) {
    const s=game.state;
    e.captives=captured(e);
    e.y??=2.2*U;
    for (const id of e.captives) {const p=s.people.find(p=>p.id===id);if(p)p.x=e.x;}
    if(e.captives.length>=2 || reach(e.x,game.center,2*U)) e.flee=true;
    if(e.flee){
      const altitude=e.retreatX!=null && reach(e.x,e.retreatX,5*U)?1:2.2;
      flyHeight(e,dt,altitude);
      return;
    }
    const target=closest(s.people,e.x,p=>p.role!=='merchant' && p.role!=='vagrant' && p.role!=='knight' && !p.captured && !p.invulnerable,5*U);
    const goal=target?.x ?? game.center;
    move(e,goal,1.2*U,dt);
    const nearTarget=target && reach(e.x,target.x,35) && e.cooldown<=0;
    const targetHeight=target && atTower(target)?40:0;
    flyHeight(e,dt,target && e.cooldown<=0?.875+targetHeight/U:2.2);
    if(nearTarget && Math.abs(e.y-targetHeight)<=.6*U){
      target.captured=true; target.aim=null;target.volley=null;
      if(target.role==='archer' && target.knightId)target.knightRoster=false;
      e.captives.push(target.id);
      e.carryingPerson=e.captives[0];e.cooldown=4;e.action='grab';
      e.flight.clip='attack';e.flight.age=0;
    }
  }
  function availableRaidLoot(loot,s){
    if(loot===s.crown)return loot.landed!==false;
    return loot.kind?loot.stock>0:!loot.taken && !loot.waterBound;
  }
  function tokenOf(loot,s){return loot===s.crown?'crown':loot.id;}
  function findRaidLoot(s,id){
    if(id==='crown')return s.crown;
    return s.coins.find(c=>c.id===id) || s.tools.find(t=>t.id===id);
  }
  function overlapsLoot(loot,e,s,scan){
    const groundY=e.y||0;
    // Tool entities in legacy saves have only a standing x coordinate.
    if(loot===s.crown)return crownPhysics.reachesRaider(loot,e,scan);
    if(loot.flight)return scan?bowTouches(loot,e.x,.125,3,.5):bowTouches(loot,e.x,(e.y||0)/U+.3,.15,.3);
    if(loot.kind)return reach(loot.x,e.x,scan?3*U:10);
    const dx=(loot.x-e.x)/U,y=loot.y/U;
    // Scanner.ComputeCorners fixes the bottom of its area at native world y=.5.
    // Both the loot trigger (.25 x .3125) and Troll (.30 x .60) have feet pivots.
    if(scan)return Math.abs(dx)<=3+.125+.01 && y<=groundY/U+1+.01 && y+.3125>=.5-.875-.01;
    const gapX=Math.max(0,Math.abs(dx)-.15-.125);
    const gapY=Math.max(0,groundY/U-y-.3125,y-(groundY/U+.6));
    return gapX*gapX+gapY*gapY<=.02*.02;
  }
  function takeRaidLoot(game,e,loot){
    const s=game.state;
    if (loot===s.crown) {
      e.loot='crown';s.crown=null;
      if(s.status==='playing'){
        s.status='lost';game.orderDefeatRetreat();
        game.say('贪婪怪拾走了皇冠。');
      }
    }
    else if(loot.kind) {e.loot=loot.kind;loot.stock=0;}
    else {
      e.loot='coin';loot.taken=true;
      e.carriedCoinSlot=loot.poolSlot??game.borrowCoinSlot();delete loot.poolSlot;
    }
    return true;
  }
  function seize(game,e,wall,dt,sceneLoot) {
    const s=game.state;
    // TriggerStay can win a physical overlap even when somebody else claimed
    // the coin, or friendly wallets are under a temporary Nobody policy.
    for(const item of sceneLoot){
      if(availableRaidLoot(item,s) && overlapsLoot(item,e,s,false))return takeRaidLoot(game,e,item);
    }
    let target=e.lootTarget==null?null:findRaidLoot(s,e.lootTarget);
    if(target && !availableRaidLoot(target,s))target=null;
    if(!target)e.lootTarget=null;
    if(!target){
      if(e.lootScanIn<=0){
        e.lootScanIn=1;
        // Unity enumerates its broad-phase results without a distance sort.
        // Persistent ids give independent layouts a stable order of their own.
        e.lootSight=sceneLoot.filter(c=>availableRaidLoot(c,s) && overlapsLoot(c,e,s,true))
          .sort((a,b)=>(a.id??Infinity)-(b.id??Infinity)).slice(0,12).map(c=>tokenOf(c,s));
      }
      for(const id of e.lootSight||[]){
        const candidate=findRaidLoot(s,id);
        if(!candidate || !availableRaidLoot(candidate,s))continue;
        if(candidate.enemyClaimer!=null && candidate.enemyClaimer!==e.id &&
           s.enemies.some(other=>other.id===candidate.enemyClaimer && other.hp>0))continue;
        if(wall && (candidate.x-wall.x)*e.side<0)continue;
        target=candidate;e.lootTarget=id;candidate.enemyClaimer=e.id;break;
      }
    }
    if(!target)return false;
    if(wall && (target.x-wall.x)*e.side<0)return false;
    e.action='grab';walkRaider(e,target.x,2.8,dt);
    return true;
  }
  function combatStructure(game,e,structure,dt) {
    const tower=structure.kind==='catapult';
    const at=tower?structure.unitX:structure.x;
    const range=big(e)?32:20;
    if(!reach(e.x,at,range)) return false;
    e.action='attack';e.vx=0;
    if(e.cooldown<=0){
      beginHeavySwing(e);
      const damage=boss(e)?20:e.kind==='ogre'?5:1;
      structure.hp-=damage;
      if(!tower)game.wallsChanged();
      e.cooldown=big(e)?1.5:1;
      if (structure.hp<=0) {
        if(tower){
          wreckage.create(game,structure);
          structure.hp=0;structure.level=0;structure.build=0;structure.unitX=structure.x;
          delete structure.firing;delete structure.crankBase;delete structure.loadedStone;structure.wind=0;
        }
        else breakWall(game,structure);
      }
    }
    return true;
  }
  function beginHeavySwing(e){
    if(!big(e))return;
    if(boss(e))e.bashLeft=!e.bashLeft;
    e.swingAge=0;
  }
  // Local Hand transform keys up to the native release event, in world units.
  const ogreHand=[[0,0],[0,0],[0,0],[0,0],[0,0],[.05,.07],[.16,.22],[.08,.22],[-.059,.234],[-.213,.234],
    [-.34,.221],[-.375,.221],[-.406,.221],[-.476,.221],[-.187,.313],[.063,.449],[.506,.747],[.607,.993]];
  const bossHand=[[.4,.125],[.4,.125],[.4,.125],[.4,.125],[.758,.441],[.963,.876]];
  function boulderHand(e){
    const ogre=e.kind==='ogre',keys=ogre?ogreHand:bossHand;
    return keys[Math.min(keys.length-1,Math.floor(e.throwPose.age*(ogre?10:6)+1e-6))];
  }
  globalThis.classicBoulderHand=boulderHand;
  function advanceThrow(game,e,dt){
    const pose=e.throwPose;
    pose.age+=dt;
    if(!pose.released && pose.age+1e-8>=(boss(e)?5/6:1.7)){
      pose.released=true;
      const [dx,y]=boulderHand(e),direction=e.dir||-e.side;
      const x=e.x+direction*dx*U;
      const shot=game.launch(x,y*U,{x:x+direction},'hostileStone',15,e.id);
      shot.variant=pose.variant;
    }
    const length=boss(e)?2:2.6;
    e.action=pose.age<length?'throw':'idle';
    if(pose.age+1e-8>=2.6)delete e.throwPose;
  }
  function enemyTick(dt) {
    const s=this.state;
    const statusAtStart=s.status;
    let sceneLoot;
    for (const e of s.enemies.slice()) {
      if(s.status!==statusAtStart)break;
      if(e.hp<=0)continue;
      e.cooldown=(e.cooldown??0)-dt;
      if(e.swingAge!=null){
        e.swingAge+=dt;
        if(e.swingAge>=(boss(e)?(e.bashLeft?1.15:19/15):1.25))delete e.swingAge;
      }
      if(e.throwPose){advanceThrow(this,e,dt);continue;}
      const canCarry=!big(e) && !airborne(e);
      if(canCarry){
        // Raiders in older saves have already left their portal.
        e.march??={time:2.04,multiplier:1};
        e.march.time+=dt;
        if (e.action !== 'walk' || e.charging || e.loot || e.flee) delete e.march.chase;
      }
      // Stagger the native one-second scanners per actor. Keep their phase
      // independent of the portal director's draw queue and save it on the actor.
      if(canCarry)e.lootScanIn=(e.lootScanIn??((Math.imul(e.id,0x9e3779b1)>>>0)/4294967296))-dt;
      // The Charge coroutine leaves its touch pickup disabled for the entire
      // one-second recovery, including the interval after the damage callback.
      if(e.recoveringLoot && e.cooldown>0){e.action='recover';e.vx=0;continue;}
      if(e.recoveringLoot)delete e.recoveringLoot;
      if(e.charging && (e.chargeLeft=(e.chargeLeft??.6)-dt)<=0) {e.charging=false;e.cooldown=1;}
      if((e.retreatAtDawn || e.shouldRetreat) && !e.charging) e.flee=true;
      e.action='walk';
      if(airborne(e)) fly(this,e,dt);
      if(e.loot || e.flee){
        e.action='flee';
        if(carryingSpoils(e)){carrySpoilsHome(this,e,dt);continue;}
        if(e.shouldRetreat && e.retreatX==null){
          const side=e.x<this.center?-1:1;
          const portal=closest(s.sites,e.x,site=>site.kind==='portal' &&
            (site.level || site.collapsePending || site.outerSpawner) && site.side===side);
          e.retreatX=portal?.x ?? (side<0?-U:s.width+U);
        }
        const destination=e.retreatX ?? (e.home+e.side*36);
        const distance=canCarry?walkRaider(e,destination,2.8,dt):move(e,destination,(e.kind==='killer'?1:1.2)*U,dt);
        if(distance<4){
          e.hp=0;
          const ids=captured(e);
          if(ids.length)s.people=s.people.filter(p=>!ids.includes(p.id));
        }
        continue;
      }
      if(airborne(e)) continue;
      const wall=closest(s.sites,e.x,b=>b.kind==='wall' && b.level && b.hp>0 && (b.x-e.x)*e.side<16,3*U);
      if(canCarry && !e.charging && (s.coins.length || s.tools.length || s.crown)){
        if(!sceneLoot){
          sceneLoot=[...s.coins,...s.tools];
          if(s.crown)sceneLoot.push(s.crown);
        }
        if(seize(this,e,wall,dt,sceneLoot))continue;
      }
      if(boss(e) && brood(this,e)){marchBoss(this,e,dt,true);continue;}
      if(big(e) && e.cooldown<=0){
        const stone=closest(s.looseStones||[],e.x,b=>!b.taken,12);
        if(stone){
          stone.taken=true;e.throwPose={age:0,variant:stone.variant??0,released:false};
          e.vx=0;e.action='throw';continue;
        }
      }
      if(wall && combatStructure(this,e,wall,dt)) continue;
      const engine=s.sites.find(b=>b.kind==='catapult' && b.level && b.hp>0 && reach(e.x,b.unitX,22));
      if(engine && combatStructure(this,e,engine,dt)) continue;
      const royal=s.player;
      const vulnerable=p=>!p.captured && !p.invulnerable && p.role!=='merchant' && p.role!=='vagrant' && !atTower(p);
      const victim=closest(s.people,e.x,vulnerable,2*U);
      const target=royal.crowned && royal.grace<=0 && reach(e.x,royal.x,2*U) &&
        (!victim || Math.abs(royal.x-e.x)<Math.abs(victim.x-e.x)) ? royal : victim;
      if(target && reach(target.x,e.x,big(e)?32:15) && e.cooldown<=0){
        const spilledRoyalCoin=target===royal && royal.coins>0;
        const direction=target!==royal&&Math.abs(e.vx)>.2*U?Math.sign(e.vx):e.dir||-e.side;
        beginHeavySwing(e);
        hitPerson(this,target,boss(e)?20:e.kind==='ogre'?5:1,direction);
        e.charging=false;
        if(!big(e) && spilledRoyalCoin)e.recoveringLoot=true;
        e.cooldown=big(e)?1.5:1;e.action='attack';e.vx=0;
        continue;
      }
      if(!big(e) && target && !wall && !e.charging && e.cooldown<=0){e.charging=true;e.chargeLeft=.6;}
      const speed=e.kind==='killer'?1:big(e)?1.2:e.charging?3:2;
      const limit=e.speedLimit>0 && !target ? e.speedLimit : Infinity;
      if(boss(e)){marchBoss(this,e,dt);continue;}
      const goal=wall ? wall.x : target ? target.x : canCarry ? trollMarchGoal(this,e,dt) : gameGoal(this,e);
      const approach=Math.min(speed*U,limit);
      if(canCarry && !e.charging)walkRaider(e,goal,approach/U,dt);
      else move(e,goal,approach,dt);
    }
  }
  function gameGoal(game,e) {
    const s=game.state;
    if (!s.player.crowned && s.crown) return s.crown.x;
    return reach(e.x,game.center,3*U) ? s.player.x : game.center;
  }
  globalThis.attachClassicCombat=attachClassicCombat;
  if(typeof module!=='undefined' && module.exports) module.exports=attachClassicCombat;
})();
