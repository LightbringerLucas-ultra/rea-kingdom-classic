/* The Classic road and crown are measured in world units. Public positions use
   the same 40-pixel scale as the rest of the editable game. */
(() => {
  'use strict';
  const box=typeof module!=='undefined' && module.exports?require('./vendor/planck.js'):globalThis.planck;
  const U=40, fixed=.02, radians=Math.PI/180, simulations=new WeakMap();
  const polygon=[[.059984,-.045810],[.098011,.048011],[-.095476,.042539],[-.066547,-.047491]];
  const center=box.Vec2(-.000516,.002520);
  const shape=box.Polygon(polygon.map(([x,y])=>box.Vec2(x,y)));

  function create(player,vx,vy) {
    const x=player.x+.0625*U*(player.dir||1),y=1.28125*U;
    return {x,y,vx,vy,age:0,landed:false,angle:0,
      launch:{x,y,vx,vy,angle:0,omega:0},steps:0};
  }
  function simulation(c) {
    let sim=simulations.get(c);
    if(sim)return sim;
    const start=c.launch;
    const world=new box.World(box.Vec2(0,-15));
    world.setContinuousPhysics(false);
    world.createBody({position:box.Vec2(0,.43-.875)}).createFixture(box.Box(218,.4375),{friction:.4});
    const body=world.createDynamicBody({position:box.Vec2(0,start.y/U),angle:start.angle||0,
      linearDamping:.1,angularDamping:.5,gravityScale:.7});
    body.createFixture(shape,{density:1,friction:.4,restitution:.5});
    body.setMassData({mass:1,center,I:.002923723+box.Vec2.dot(center,center)});
    body.setLinearVelocity(box.Vec2(start.vx/U,start.vy/U));
    body.setAngularVelocity(start.omega||0);
    if(!start.legacy)body.applyTorque(-.25*start.vx/U);
    sim={world,body,touch:false};
    world.on('begin-contact',()=>{sim.touch=true;});
    // Recreate the contact manifold of a mid-flight save, including a bounce.
    for(let i=0;i<c.steps;i++)world.step(fixed,8,3);
    simulations.set(c,sim);
    return sim;
  }
  function advance(c,dt) {
    c.age=(c.age??1)+dt;
    if(!c.launch && c.landed===false){
      c.launch={x:c.x,y:c.y,vx:c.vx,vy:c.vy,angle:0,omega:0,legacy:true};
      c.steps=0;
    }
    if(!c.launch && !c.rest)c.rest={y:c.y??4,angle:0,time:c.age};
    if(!c.rest){
      const sim=simulation(c);
      c.remainder=(c.remainder||0)+dt;
      while(c.remainder+1e-9>=fixed){
        c.remainder=Math.max(0,c.remainder-fixed);
        sim.world.step(fixed,8,3);
        c.steps++;
        const body=sim.body,pos=body.getPosition(),vel=body.getLinearVelocity();
        c.x=c.launch.x+pos.x*U;c.y=pos.y*U;c.vx=vel.x*U;c.vy=vel.y*U;c.angle=body.getAngle();
        if(sim.touch && !c.landed){c.landed=true;c.contactStep=c.steps;c.landedAt=c.age-c.remainder;}
        if(c.landed && c.steps-c.contactStep>=50){
          c.rest={y:c.y,angle:c.angle,time:c.age-c.remainder};
          c.vx=0;c.vy=0;simulations.delete(c);break;
        }
      }
    }
    if(c.rest){
      const elapsed=Math.max(0,c.age-c.rest.time);
      const ease=t=>1-(1-Math.min(1,t))**2;
      const upright=Math.atan2(Math.sin(c.rest.angle),Math.cos(c.rest.angle));
      c.angle=upright*(1-ease(elapsed/.1));
      c.y=elapsed<.3?c.rest.y+(.425*U-c.rest.y)*ease(elapsed/.3):
        (.525+.1*Math.sin(elapsed-.3))*U;
      c.glowAlpha=.3+.2*Math.sin(Math.max(0,elapsed-.3)*1.7);
    }
  }
  // The rotated crown's trigger is a .25 x .15625 rectangle. Include the
  // Box2D polygon skins in the separating-axis test against the actor box.
  function overlaps(c,x,low,high,halfWidth){
    const a=c.angle||0,co=Math.cos(a),si=Math.sin(a);
    const half=.125,h=.078125,mid=(low+high)/2,v=(high-low)/2;
    const dx=(x-c.x)/U,dy=mid-c.y/U;
    return Math.abs(dx)<=halfWidth+half*Math.abs(co)+h*Math.abs(si)+.02 &&
      Math.abs(dy)<=v+half*Math.abs(si)+h*Math.abs(co)+.02 &&
      Math.abs(dx*co+dy*si)<=half+halfWidth*Math.abs(co)+v*Math.abs(si)+.02 &&
      Math.abs(-dx*si+dy*co)<=h+halfWidth*Math.abs(si)+v*Math.abs(co)+.02;
  }
  function reachesRider(c,p){
    return c.landed!==false && (c.age??1)>=1 && overlaps(c,p.x-.05*U*(p.dir||1),.04,1.18,.37);
  }
  function reachesRaider(c,e,scan){
    const y=(e.y||0)/U;
    return c.landed!==false && overlaps(c,e.x,scan?-.375:y,y+(scan?1:.6),scan?3:.15);
  }
  function recover(game,c){
    const s=game.state;
    s.returningCrown={x:c.x,y:c.y,startX:c.x,startY:c.y,angle:c.angle||0,startAngle:c.angle||0,age:0};
    s.crown=null;
  }
  function returnToHead(game,dt){
    const s=game.state,c=s.returningCrown,p=s.player;
    if(!c)return;
    c.age+=dt;
    const t=Math.min(1,c.age/.2),x=p.x+.0625*U*(p.dir||1),y=1.28125*U;
    c.x=c.startX+(x-c.startX)*t;c.y=c.startY+(y-c.startY)*t;
    c.angle=Math.atan2(Math.sin(c.startAngle),Math.cos(c.startAngle))*Math.max(0,1-c.age/.1);
    c.glowAlpha=Math.max(0,1-Math.max(0,c.age-.2)/.4);
    if(c.age+1e-8>=1){
      p.crowned=true;s.returningCrown=null;game.say('你夺回了皇冠。');
    }
  }
  const api={create,advance,reachesRider,reachesRaider,recover,returnToHead};
  if(typeof module!=='undefined' && module.exports)module.exports=api;
  else globalThis.classicCrown=api;
})();
