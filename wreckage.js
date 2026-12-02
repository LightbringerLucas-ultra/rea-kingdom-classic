/* The six pieces of a broken siege engine share a 50 Hz collision world. */
(() => {
  'use strict';
  const node=typeof module!=='undefined' && module.exports;
  const box=node?require('./vendor/planck.js'):globalThis.planck;
  const shapes=(node?require('./assets/building-motion.js'):globalThis.ClassicBuildingMotion).wreck;
  const v=box.Vec2,worlds=new WeakMap();
  function simulate(wreck){
    const world=new box.World(v(0,-15));
    world.createBody().createFixture(box.Box(80,.25,v(0,-.25),0),{friction:.4});
    const bodies=wreck.parts.map((pose,i)=>{
      if(!pose)return null;
      const part=shapes[i];
      const body=world.createDynamicBody({position:v(pose.x,pose.y),angle:pose.angle,
        linearDamping:part.linearDrag,angularDamping:part.angularDrag});
      const shape=part.radius?box.Circle(part.radius):box.Polygon(part.polygon.map(([x,y])=>v(x,y)));
      body.createFixture(shape,{density:1,friction:.4});
      body.setMassData({mass:1,center:body.getLocalCenter().clone(),I:body.getInertia()/body.getMass()});
      body.setLinearVelocity(v(pose.vx,pose.vy));body.setAngularVelocity(pose.spin);
      return body;
    });
    if(bodies[0] && bodies[3])world.createJoint(box.RevoluteJoint({
      localAnchorA:v(0,0),localAnchorB:v(.421875,.171875),collideConnected:false
    },bodies[0],bodies[3]));
    const result={world,bodies};worlds.set(wreck,result);return result;
  }
  function create(game,engine){
    const wreck={x:engine.unitX,side:engine.side,age:0,remainder:0,
      parts:shapes.map((p,i)=>({x:p.x,y:p.y,angle:0,vx:i===1?-2:0,vy:i===1?.6:0,
        spin:0,until:3+Math.floor(game.random()*7)}))};
    (game.state.siegeWrecks??=[]).push(wreck);
  }
  function advance(state,dt){
    if(!state.siegeWrecks)return;
    for(const wreck of state.siegeWrecks){
      const {world,bodies}=worlds.get(wreck)||simulate(wreck);
      wreck.age+=dt;wreck.remainder+=dt;
      while(wreck.remainder+1e-9>=.02){
        wreck.remainder-=.02;world.step(.02,8,3);
      }
      for(let i=0;i<bodies.length;i++){
        const body=bodies[i],p=wreck.parts[i];if(!body)continue;
        if(wreck.age+1e-8>=p.until){world.destroyBody(body);bodies[i]=null;wreck.parts[i]=null;continue;}
        const xy=body.getPosition(),velocity=body.getLinearVelocity();
        p.x=xy.x;p.y=xy.y;p.angle=body.getAngle();p.vx=velocity.x;p.vy=velocity.y;p.spin=body.getAngularVelocity();
      }
    }
    state.siegeWrecks=state.siegeWrecks.filter(w=>w.parts.some(Boolean));
    if(!state.siegeWrecks.length)delete state.siegeWrecks;
  }
  const api={create,advance};
  if(node)module.exports=api;else globalThis.classicSiegeWreckage=api;
})();
