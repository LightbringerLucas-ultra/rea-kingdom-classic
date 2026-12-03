/* Field coins in Classic build 1062187. The coin's origin is its lower edge,
   measured vertically from the rider's feet. The purse has separate geometry. */
(() => {
  'use strict';
  const box=typeof module!=='undefined' && module.exports?require('./vendor/planck.js'):globalThis.planck;
  const U=40,step=.02,worlds=new WeakMap();
  const shape=box.Box(.125,.15625,box.Vec2(0,.15625));
  function begin(c){
    const world=new box.World(box.Vec2(0,-15));
    world.setContinuousPhysics(false);
    world.createBody({position:box.Vec2(0,.43-.875)})
      .createFixture(box.Box(218,.4375),{friction:.4});
    const body=world.createDynamicBody({position:box.Vec2(0,c.y/U),
      linearVelocity:box.Vec2(c.vx/U,c.vy/U),fixedRotation:true});
    body.createFixture(shape,{density:1/(.25*.3125),friction:.4,restitution:.5});
    const sim={world,body,origin:c.x,touched:false};
    world.on('begin-contact',()=>{sim.touched=true;});
    worlds.set(c,sim);
    return sim;
  }
  function advance(c,dt){
    if(c.fieldSettled)return false;
    const sim=worlds.get(c)||begin(c);
    c.fieldRemainder=(c.fieldRemainder||0)+dt;
    sim.touched=false;
    while(c.fieldRemainder+1e-10>=step){
      c.fieldRemainder=Math.max(0,c.fieldRemainder-step);
      sim.world.step(step,8,3);
    }
    const pos=sim.body.getPosition(),vel=sim.body.getLinearVelocity();
    c.x=sim.origin+pos.x*U;c.y=pos.y*U;c.vx=vel.x*U;c.vy=vel.y*U;
    if(!sim.body.isAwake()){c.fieldSettled=true;worlds.delete(c);}
    return sim.touched;
  }
  function reachesRider(c,p){
    // The two Box2D polygons each extend .01 units beyond their core shape.
    const gapX=Math.max(0,Math.abs(c.x-(p.x-.05*U*p.dir))-(.37+.125)*U);
    const gapY=Math.max(0,c.y-1.18*U,(.04-.3125)*U-c.y);
    return gapX*gapX+gapY*gapY<=(.02*U)**2;
  }
  function reachesPerson(c,p){
    if(p.role==='archer'){
      const gapX=Math.max(0,Math.abs(c.x-p.x)-(.125+.165)*U);
      const gapY=Math.max(0,c.y-.64*U,-.3125*U-c.y);
      return gapX*gapX+gapY*gapY<=(.02*U)**2;
    }
    const knight=p.role==='knight',offset=knight?.07*(p.dir||1):0;
    return Math.abs(c.x-p.x-offset*U)<=(.125+(knight?.25:.165))*U &&
      c.y<=(knight?.9:.64)*U && c.y>=-.3125*U;
  }
  const fieldCoins={advance,reachesRider,reachesPerson};
  if(typeof module!=='undefined' && module.exports)module.exports=fieldCoins;
  else globalThis.classicFieldCoins=fieldCoins;
})();
