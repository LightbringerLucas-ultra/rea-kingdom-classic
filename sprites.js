/* Draw native animation timelines at the simulation's 40 pixels per world unit. */
(() => {
  'use strict';
  const data=globalThis.CLASSIC_ACTOR_FRAMES;
  if(!data || typeof Image==='undefined')return;
  const atlas=new Image();
  atlas.src=(globalThis.classicAtlasURL?.('assets/actors.png') ?? 'assets/actors.png');
  const dyeMap=new Image();
  dyeMap.src=(globalThis.classicAtlasURL?.('assets/actor-dyes.png') ?? 'assets/actor-dyes.png');
  const breathAtlas=new Image(),breathing=new WeakMap();
  breathAtlas.src=(globalThis.classicAtlasURL?.('assets/horse-breath.png') ?? 'assets/horse-breath.png');
  // Seven 12 Hz frames occupy the start of an 18-tick clip; the last frame is empty.
  const breathFrames=[[0,2,2,19,-21],[2,3,3,19,-21],[5,4,4,19,-21],[9,5,5,20,-20],
    [14,7,5,19,-20],[21,7,4,19,-20],[28,7,4,20,-21]];
  function drawBreath(g,horse,time){
    let clock=breathing.get(horse);
    if(!clock && !horse.puff)return;
    if(!clock){clock={active:false,start:-Infinity};breathing.set(horse,clock);}
    if(horse.puff && (!clock.active || time<clock.start || time-clock.start>=1.5))clock.start=time;
    clock.active=!!horse.puff;
    const tick=Math.floor((time-clock.start)*12+1e-7),frame=breathFrames[tick];
    if(!frame||!breathAtlas.complete||!breathAtlas.naturalWidth)return;
    const [sx,w,h,x,y]=frame,scale=data.units/32;
    g.drawImage(breathAtlas,sx,0,w,h,x*scale,y*scale,w*scale,h*scale);
    globalThis.classicFire?.cover(g,breathAtlas,sx,0,w,h,x*scale,y*scale,w*scale,h*scale);
  }
  const coloredFrames=new Map();
  const horseDyes={regular:['#d3d2c3','#be7250'],fast:['#65655c','#2f2c2a']};
  const clocks=new WeakMap();
  // The native death animation keeps playing after loot and combat have resolved.
  const fallenByState=new WeakMap();
  const fallenKinds=new Set(['rabbit','deer','greed','masked','tough','floater','ogre','breeder','killer']);
  globalThis.recordClassicActorDeath=function(state,target){
    if(!fallenKinds.has(target.kind))return;
    let bodies=fallenByState.get(state);
    if(!bodies){bodies=[];fallenByState.set(state,bodies);}
    const boss=target.kind==='breeder'||target.kind==='killer';
    const body={kind:target.kind,x:target.x,y:target.y,dir:target.dir,hp:0,defeatedAt:state.elapsed,
      boss,wildlife:target.kind==='rabbit'||target.kind==='deer'};
    if(target.kind==='floater')body.fall={x:target.x,y:target.y??0,dx:target.vx||0,
      dy:(target.flight?.vy||0)*data.units,lift:target.flight?.lift||0,tick:0};
    bodies.push(body);
  };
  globalThis.drawClassicFallenActors=function(g,state,cam,ground,visible,wildlife){
    const bodies=fallenByState.get(state);
    if(!bodies)return;
    for(let i=bodies.length-1;i>=0;i--){
      const p=bodies[i];
      // The native Animator enters Death on the first update following the hit.
      // When a tab returns from suspension, keep the animation on the world clock.
      if(p.poseAt==null && state.elapsed>p.defeatedAt)p.poseAt=Math.min(state.elapsed,p.defeatedAt+1/30);
      const poseAge=state.elapsed-(p.poseAt??p.defeatedAt);
      if(poseAge>=(p.boss?10:3)){bodies.splice(i,1);continue;}
      if(p.wildlife!==wildlife)continue;
      if(p.fall){
        const fall=p.fall,targetTick=Math.floor((state.elapsed-p.defeatedAt)/.02);
        const floor=(.22-.875)*data.units;
        while(fall.tick<targetTick){
          const thrust=fall.tick*.02<fall.lift?8:0;
          fall.dy+=(thrust-4.5)*data.units*.02;
          fall.y+=fall.dy*.02;fall.x+=fall.dx*.02;
          if(fall.y<=floor){fall.y=floor;fall.dy=0;fall.dx*=.9;}
          fall.tick++;
        }
        p.x=fall.x;p.y=fall.y;
      }
      if(!visible(p.x))continue;
      g.save();
      if(!p.boss)g.globalAlpha*=Math.min(1,3-poseAge);
      localClassicActor(g,p.kind,p.x-cam,ground,p,state.elapsed,false);
      g.restore();
    }
    if(!bodies.length)fallenByState.delete(state);
  };
  function elapsed(actor,slot,clip,t) {
    let record=clocks.get(actor);
    if(!record){record={};clocks.set(actor,record);}
    if(!record[slot] || record[slot].clip!==clip || t<record[slot].start)
      record[slot]={clip,start:t};
    return Math.max(0,t-record[slot].start);
  }
  function at(keys,tick) {
    let lo=0,hi=keys.length;
    while(lo+1<hi){const mid=(lo+hi)>>1;if(keys[mid][0]>tick)hi=mid;else lo=mid;}
    return keys[lo][1];
  }
  // Older mid-stun saves have no recorded impulse. Estimate their arc at the prefab midpoint.
  const physicsStep=.02,animatorFrame=1/60;
  const poseEpsilon=1e-5;
  const bumpHeights=[0];
  let bumpVelocity=5*Math.SQRT1_2, height=0;
  do{
    bumpVelocity=(bumpVelocity-15*physicsStep)/(1+physicsStep);
    height+=bumpVelocity*physicsStep;
    bumpHeights.push(Math.max(0,height));
  }while(height>0);
  const landedAt=(bumpHeights.length-1)*physicsStep+animatorFrame;
  function stunnedPose(p){
    const known=Number.isFinite(p.stunDuration);
    const age=known?Math.max(0,p.stunDuration-p.invulnerable):0;
    if(known && age<animatorFrame-poseEpsilon)return {clip:'peasant_idle',time:0,lift:0};
    const groundFrame=Number.isFinite(p.shove?.groundedAt)?p.shove.groundedAt+animatorFrame:landedAt;
    if(known && age<groundFrame-poseEpsilon){
      const tick=Math.min(bumpHeights.length-1,Math.round(age/physicsStep));
      return {clip:'peasant_stunned',time:0,lift:bumpHeights[tick]*data.units};
    }
    // Peasant.Update sets GetUp below one second remaining. The Animator
    // consumes that trigger on its following frame, then exits the clip to Idle.
    const getupAt=known?Math.max(groundFrame,(Math.floor((p.stunDuration-1)/animatorFrame)+2)*animatorFrame):0;
    const recoveryTime=known?age-getupAt:1-p.invulnerable-animatorFrame;
    if(recoveryTime< -poseEpsilon)return {clip:'peasant_ground',time:0,lift:0};
    const getup=data.clips.peasant_getup;
    const idleAt=getup.length/getup.hz+animatorFrame;
    if(recoveryTime<idleAt-poseEpsilon){
      const time=Math.min(Math.max(0,recoveryTime+poseEpsilon),(getup.length-1)/getup.hz);
      return {clip:'peasant_getup',time,lift:0};
    }
    return {clip:'peasant_idle',time:Math.max(0,recoveryTime-idleAt),lift:0};
  }
  function releaseAge(p,t) {
    if(Number.isFinite(p.bowReleasedAt))return t-p.bowReleasedAt;
    // Saves written during a volley before the pose clock was recorded.
    return p.volley && p.timer>=0?1.3-p.timer:Infinity;
  }
  function selected(kind,p,moving,t) {
    const act=p.action, walking=moving ?? (act==='walk' || Math.abs(p.vx||0)>1);
    const running=p.running || act==='run' || Math.abs(p.vx||0)>45;
    const step=running?'run':walking?'walk':'idle';
    const dead=act==='death'||act==='die'||p.hp===0;
    if(kind==='deer'){
      const m=p.mode;
      return 'deer_'+(dead?'die':m==='eat'?'eat':m==='run'||m==='return'?'run':m==='wander'||m==='walk'?'walk':'look');
    }
    if(kind==='rabbit' || kind==='bunny')return 'bunny_'+(dead?'dead':(p.hopWalking??(p.mode==='hop'))?'walk':'stand');
    if(kind==='vagrant')return 'beggar_'+(dead?'die':act==='duck'?'duck':step);
    if(kind==='citizen')return 'peasant_'+(act==='getup'?'getup':act==='ground'?'ground':act==='stunned'?'stunned':step);
    if(kind==='archer'){
      const age=releaseAge(p,t),clip=data.clips.archer_shoot;
      const releasing=age>=0 && age<=clip.length/clip.hz+poseEpsilon;
      return 'archer_'+(act==='stunned'?'stunned':p.aim?'shoot_prep':releasing?'shoot':step);
    }
    if(kind==='builder')return 'worker_'+(act==='work'?'hammer':act==='push'?'push':act==='stunned'?'stunned':step);
    if(kind==='farmer')return 'farmer_'+(act==='work'?'work':act==='stunned'?'stunned':step);
    if(kind==='knight'){
      if(act==='block' && Number.isFinite(p.blockUntil)){
        // Native hit flinch precedes the half-second guard. The mover is
        // paused for a full second, independently of this visible gesture.
        const age=t-p.blockUntil+1;
        return 'knight_'+(age<1/30?'idle':age<2/30?'walk':age<7/30?'run':
          age<10/30?'walk':age<.4-poseEpsilon?'idle':age<.9-poseEpsilon?'block':'idle');
      }
      return 'knight_'+(act==='rally'?'rally':act==='block'?'block':act==='retreat'?'retreat':act==='attack'?'slash':step);
    }
    if(kind==='merchant')return 'merchant_'+(walking?'walk':'idle');
    if(kind==='mule')return 'mule_'+(walking?(p.unpacked||p.returning?'walk_no_pack':'walk'):'stand');
    if(kind==='greed'||kind==='masked'||kind==='tough'){
      if(!dead && p.recoveringLoot && p.cooldown>0){
        // The controller exits at 20% of the 1.3-second clip. The pickup lock lasts longer.
        if(1-p.cooldown<=.26+1e-6)return 'troll_recover';
        return Math.abs(p.vx||0)>.01*data.units?'troll_walk':'troll_stand';
      }
      return 'troll_'+(dead?'die':p.charging?'charge':p.loot?'walk_hold':act==='attack'?'charge':act==='idle'?'stand':'walk');
    }
    if(kind==='floater'){
      if(dead)return 'squid_death';
      if(p.flight?.clip==='dive_in' && p.flight.fromMove!=null && p.flight.age<.125)return 'squid_move';
      return 'squid_'+(p.flight?.clip??(act==='grab'?'attack':act==='dive_in'?'dive_in':act==='dive_out'?'dive_out':'move'));
    }
    if(kind==='ogre' || kind==='breeder' || kind==='killer'){
      const ogre=kind==='ogre',left=p.bashLeft??(p.dir<0),length=ogre?1.25:left?1.15:19/15;
      const swing=p.swingAge??(act==='attack'?1.5-(p.cooldown??1.5):Infinity);
      const action=dead?(ogre?'die':'death'):act==='throw'?'throw':act==='puke'?'puke':
        swing<length?(ogre?'bash':left?'bash_left':'bash_right'):act==='idle'||act==='attack'?'idle':'walk';
      return (ogre?'ogre_':'boss_')+action;
    }
    return null;
  }
  function tinted(id,colors) {
    if(!colors || !data.masked[id] || !dyeMap.complete || !dyeMap.naturalWidth)return null;
    const key=id+':'+colors.join(':');
    if(coloredFrames.has(key))return coloredFrames.get(key);
    const [x,y,w,h]=data.frames[id];
    const frame=document.createElement('canvas');frame.width=w;frame.height=h;
    const cg=frame.getContext('2d');cg.drawImage(atlas,x,y,w,h,0,0,w,h);
    const patch=document.createElement('canvas');patch.width=w;patch.height=h;
    const pg=patch.getContext('2d');
    for(let layer=0;layer<2;layer++){
      if(!(data.masked[id] & (1<<layer)) || !colors[layer])continue;
      const my=y+data.height*layer;
      pg.globalCompositeOperation='copy';pg.fillStyle=colors[layer];pg.fillRect(0,0,w,h);
      pg.globalCompositeOperation='multiply';pg.drawImage(dyeMap,x,my,w,h,0,0,w,h);
      pg.globalCompositeOperation='destination-in';pg.drawImage(dyeMap,x,my,w,h,0,0,w,h);
      cg.drawImage(patch,0,0);
    }
    if(coloredFrames.size>=1024)coloredFrames.delete(coloredFrames.keys().next().value);
    coloredFrames.set(key,frame);return frame;
  }
  function drawFrame(g,id,dx=0,dy=0,colors) {
    if(id===undefined || id<0)return;
    const [x,y,w,h,px,py,ppu]=data.frames[id],scale=data.units/ppu;
    const changed=tinted(id,colors);
    g.drawImage(changed||atlas,changed?0:x,changed?0:y,w,h,dx-px*scale,dy-py*scale,w*scale,h*scale);
    globalThis.classicFire?.cover(g,changed||atlas,changed?0:x,changed?0:y,w,h,dx-px*scale,dy-py*scale,w*scale,h*scale);
  }
  function clipTick(c,time){
    const n=Math.max(0,Math.floor(time*c.hz+1e-6));
    return c.loop?n%c.length:Math.min(n,c.length-1);
  }
  function drawClip(g,key,time,colors) {
    const c=data.clips[key];
    if(!c)return null;
    const tick=clipTick(c,time);
    drawFrame(g,at(c.keys,tick),0,0,colors);
    if(c.arm)drawFrame(g,at(c.arm,tick));
    return {c,tick};
  }
  function attachment(g,pose,name,id,fallback) {
    const keys=pose?.c.joints?.[name];
    const pos=keys?at(keys,pose.tick):fallback;
    if(pos)drawFrame(g,id,pos[0]*data.units,-pos[1]*data.units);
  }
  function horseGait(p,moving){
    return p.gait==='rear'?'rearing':p.gait==='eat'||p.grazing?'eat':p.gait==='run'||p.running?'gallop':
      p.gait==='walk'||moving||p.moving?'walk':'idle';
  }
  globalThis.localClassicTorchPose=function(x,y,p,t,moving){
    if(!atlas.complete || !atlas.naturalWidth)return null;
    const gait=horseGait(p,moving),time=elapsed(p,'monarch','player_horse_'+gait,t);
    const royal=p.gender==='queen'||p.gender==='female'?'queen':'king';
    const clip=data.clips['player_'+royal+'_'+gait];
    if(!clip)return null;
    const [tx,ty]=clip.joints?.torch?at(clip.joints.torch,clipTick(clip,time)):[0,0];
    return {x:Math.round(x)+(p.dir<0?-1:1)*(tx+.5)*data.units,y:Math.round(y)-(ty+1.15625)*data.units,dir:p.dir};
  };
  function localClassicActor(g,kind,x,y,p,t,moving,torch=p?.torch,onFlame) {
    if(!atlas.complete || !atlas.naturalWidth || !p)return false;
    const rider=kind==='monarch'||kind==='king'||kind==='queen';
    const horse=rider||kind==='horse';
    const gait=horseGait(p,moving);
    const stun=kind==='citizen' && p.stunned?stunnedPose(p):null;
    const rally=kind==='knight' && Number.isFinite(p.rallyAt) && t>=p.rallyAt && t-p.rallyAt<.875 &&
      p.action!=='attack' && p.action!=='block';
    const key=stun?.clip || (rally?'knight_rally':horse?'player_horse_'+gait:selected(kind,p,moving,t));
    if(!data.clips[key])return false;
    let time=Number.isFinite(p.defeatedAt)?Math.max(0,t-(p.poseAt??p.defeatedAt)):elapsed(p,kind,key,Number.isFinite(t)?t:0);
    if(stun)time=stun.time;
    else if(key==='archer_shoot')time=releaseAge(p,t);
    else if(key==='archer_shoot_prep' && Number.isFinite(p.aim.remaining))
      time=(p.aim.perfect ? .4/3 : .4)-p.aim.remaining;
    else if(key==='worker_push'){
      // Each new two-second work order re-triggers Push on the next
      // update, before its looping 1.5 s clip has finished a second lap.
      const clock=clocks.get(p)[kind];
      if(time>2+poseEpsilon){clock.start=t;time=0;}
    }
    else if(key==='merchant_walk'){
      // Animator advances normalized time in single precision. At six
      // poses per second an exact frame boundary can fall either way.
      const clock=clocks.get(p)[kind],c=data.clips[key],length=c.length/c.hz;
      const delta=t-(clock.last??t);
      clock.phase=Math.fround((clock.phase||0)+Math.fround(delta/length));
      clock.last=t;
      time=Math.floor(Math.fround((clock.phase%1)*c.length))/c.hz;
    }
    else if(rally)time=t-p.rallyAt;
    else if(kind==='floater' && !Number.isFinite(p.defeatedAt) && p.flight){
      time=p.flight.age+(key==='squid_move' && p.flight.clip==='dive_in'?(p.flight.fromMove||0):0);
    }
    else if(key.endsWith('_throw') && p.throwPose)time=p.throwPose.age;
    else if(key.includes('_bash') && Number.isFinite(p.swingAge))time=p.swingAge;
    else if(key==='troll_recover')time=Math.max(0,1-p.cooldown);
    else if(key==='bunny_walk' && Number.isFinite(p.hopAnimTime)){
      const clip=data.clips[key],length=Math.fround(clip.length*Math.fround(1/clip.hz));
      const phase=Math.fround(p.hopAnimTime/length)%1;
      const sample=Math.fround(Math.fround(phase*length)*clip.hz);
      time=Math.floor(sample)/clip.hz;
    }
    g.save();
    g.imageSmoothingEnabled=false;
    const lift=stun && Number.isFinite(p.shove?.lift)?p.shove.lift*data.units:stun?.lift;
    g.translate(Math.round(x),Math.round(y-(lift??(kind==='floater'?(p.y??0):0))));
    g.scale(p.dir<0?-1:1,1);
    const outfit=p.outfitColor || p.skinColor?[kind==='vagrant'?p.beggarColor:p.outfitColor,p.skinColor]:null;
    if(horse)drawBreath(g,p,t);
    const pose=drawClip(g,key,time,horse?horseDyes[p.steed||'regular']:outfit);
    if(p.throwPose && !p.throwPose.released && globalThis.classicBoulderHand){
      const [dx,dy]=globalThis.classicBoulderHand(p);
      globalThis.drawClassicProjectile?.(g,'boulder_'+p.throwPose.variant,dx*data.units,-dy*data.units);
    }
    if(rider){
      const royal=(kind==='queen'||p.gender==='queen'||p.gender==='female')?'queen':'king';
      const monarch=drawClip(g,'player_'+royal+'_'+gait,time,outfit);
      if(torch){
        const keys=monarch?.c.joints?.torch;
        const [tx,ty]=keys?at(keys,monarch.tick):[0,0];
        drawFrame(g,data.extra.torch,tx*data.units,-ty*data.units);
        const dx=(tx+.5)*data.units,dy=-(ty+1.15625)*data.units;
        if(onFlame)onFlame({x:Math.round(x)+(p.dir<0?-dx:dx),y:Math.round(y)+dy,dir:p.dir});
        else if(!globalThis.classicFire?.draw(g,'tiny',dx,dy,t,data.units/32)){
          g.save();g.translate(dx,dy);drawClip(g,'fire_small_burn',t);g.restore();
        }
      }
      if(p.crowned)attachment(g,monarch,'crown',royal==='queen'?data.extra.queenCrown:data.extra.crown,[.0625,1.28125]);
    } else if(kind==='masked'||kind==='tough'){
      // Mask artwork follows the source clip's animated Head transform.
      const variant=Number.isFinite(p.mask)?Math.max(0,Math.min(6,Math.floor(p.mask))):(p.id??0)%7;
      if(p.hp>1)attachment(g,pose,'head',data.extra['troll_masks_'+variant],[0,0]);
    }
    g.restore();return true;
  }
  globalThis.localClassicActor=localClassicActor;
  globalThis.localClassicTorchFlame=function(g,pose,t){
    if(!pose)return;
    if(globalThis.classicFire?.draw(g,'tiny',pose.x,pose.y,t,data.units/32,pose.dir))return;
    g.save();g.globalCompositeOperation='lighter';g.translate(pose.x,pose.y);g.scale(pose.dir<0?-1:1,1);
    drawClip(g,'fire_small_burn',t);g.restore();
  };
})();
