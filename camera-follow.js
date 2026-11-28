/* MainCamera positions and curve keys use world units. */
(() => {
  'use strict';
  function smooth(t) { return t*t*(3-2*t); }
  function seekSpeed(distance) {
    if (distance<1.2) return 1+1.5*smooth(distance/1.2);
    if (distance<5) return 2.5;
    return 2.5+27.5*smooth(Math.min(1,(distance-5)/7));
  }
  function leadDistance(time) {
    if (time<=3) return 0;
    if (time>=6) return 2;
    const t=(time-3)/3, left=1-t;
    return 2*smooth(t)+3*(.6183401942253113*t*left*left+.023091942071914673*t*t*left);
  }
  function advance(model, target, direction, dt) {
    if (model.direction!==direction) model.leadTime=0;
    else model.leadTime+=dt;
    model.direction=direction;
    const change=leadDistance(model.leadTime)*direction-model.lead;
    model.lead+=Math.max(-5*dt,Math.min(5*dt,change));
    if (model.seek) {
      const distance=Math.abs(model.seek);
      model.seek-=Math.sign(model.seek)*Math.min(distance,seekSpeed(distance)*dt);
      model.leadTime=0;
    }
    model.position=target+model.seek+model.lead;
    return model.position;
  }
  function pixel(value) {
    const scaled=value*32, low=Math.floor(scaled);
    return (scaled-low===.5 ? (low%2===0?low:low+1) : Math.round(scaled))/32;
  }
  function displayed(position, shake=0) {
    // MainCamera rounds the follow transform and shake transform separately.
    return pixel(position)+pixel(shake);
  }
  function focus(view,state,ending,creditsX) {
    const intro=state.intro;
    const fixedIntro=intro?.stage==='waiting' || intro?.stage==='pan';
    const mode=Number.isFinite(creditsX)?'credits':ending?'ending':state.travel?'travel':fixedIntro?'intro':state.crown?'crown':'rider';
    const x=mode==='credits'?creditsX:mode==='travel'?state.travel.cursorX:mode==='intro'?intro.cameraX:mode==='crown'?state.crown.x:state.player.x;
    const target=x/40;
    let model=view.follow;
    if (!model || model.state!==state) {
      model=view.follow={state,mode,position:target,previousTarget:target,elapsed:state.elapsed,
        direction:0,leadTime:0,lead:0,seek:0};
    }
    const dt=Math.max(0,Math.min(.1,state.elapsed-model.elapsed));
    const jumped=mode==='rider' && Math.abs(target-model.previousTarget)>1;
    if (mode!==model.mode || jumped) {
      const skipIntro=model.mode==='intro' && state.tutorialDone;
      const seekToRider=mode==='rider' && !skipIntro || mode==='crown';
      model.seek=seekToRider ? (view.displayedCenter??pixel(model.position))-target : 0;
      model.lead=0;
      model.leadTime=0;
      model.mode=mode;
    }
    model.elapsed=state.elapsed;
    model.previousTarget=target;
    if (mode==='rider' || mode==='crown') return advance(model,target,mode==='rider'?state.player.dir:0,dt)*40;
    model.position=target;
    return x;
  }
  const api={focus,displayed};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  globalThis.classicCameraFollow=api;
})();
