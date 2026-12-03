/* Classic 5.3.4f1 local scenery. Sprite units, pivots and draw order come from the prefab atlas. */
(() => {
  const data = globalThis.ClassicSceneryData;
  if (!data || typeof Image === 'undefined') return;
  const image = new Image();
  image.src = (globalThis.classicAtlasURL?.('assets/classic-scenery.png') ?? 'assets/classic-scenery.png');
  const motion=globalThis.ClassicBuildingMotion, poses=new Image();
  if(motion)poses.src=motion.atlas;
  function motionFrame(g,index,x,y,size=32){
    const source=index*32;
    g.drawImage(poses,source,0,size,size,x,y,size,size);
    globalThis.classicFire?.cover(g,poses,source,0,size,size,x,y,size,size);
  }
  function drawChest(g,site,now,closed,x,y){
    const age=now-(site.chestOpenedAt??Infinity);
    if(!closed && age<0)return;
    const emptyAge=now-(site.chestEmptyAt??Infinity);
    if(!closed && emptyAge>=11)return;
    const index=closed?0:emptyAge>=0?4:Math.min(3,Math.floor(age*12+1e-8));
    g.save();
    if(!closed && emptyAge>10)g.globalAlpha*=Math.max(0,11-emptyAge);
    if(motion && poses.complete && poses.naturalWidth)motionFrame(g,index,x-16,y-32);
    else frame(g,'treasure',x,y);
    g.restore();
  }
  const stock = {
    bow: ['ShopBow', 'tools_bow', .4, .3],
    hammer: ['ShopHammer', 'tools_hammer', -1.05, .25],
    scythe: ['ShopScythe', 'tools_scythe', -1.12, .2]
  };
  // Point-light depths and radii measured with the castle and both tool shops lit.
  const campLamp={z:-.48781088,range:3.31855869,power:1.7654655};
  const shopLamp={z:-.05000639,range:3.15152287,power:1.6262691};
  let wheel;
  function wheelFrame(name) {
    if(wheel || !globalThis.document?.createElement)return wheel||name;
    // A transparent margin keeps the rotated rectangle's antialiased edge
    // outside the wood and away from neighbouring sprites on the atlas.
    const [x,y,w,h,dx,dy]=data.frames[name],sheet=document.createElement('canvas');
    sheet.width=w+4;sheet.height=h+4;
    sheet.getContext('2d').drawImage(image,x,y,w,h,2,2,w,h);
    return wheel={sheet,dx:dx-2,dy:dy-2};
  }
  const frame = (g, name, x = 0, y = 0) => {
    if(name?.sheet){
      const {sheet,dx,dy}=name,w=sheet.width,h=sheet.height;
      g.drawImage(sheet,x+dx,y+dy);
      globalThis.classicFire?.cover(g,sheet,0,0,w,h,x+dx,y+dy,w,h);
      return;
    }
    const f = data.frames[name];
    if (f) {
      g.drawImage(image, f[0], f[1], f[2], f[3], x + f[4], y + f[5], f[2], f[3]);
      globalThis.classicFire?.cover(g,image,f[0],f[1],f[2],f[3],x+f[4],y+f[5],f[2],f[3]);
    }
  };
  const coatCache = new WeakMap();
  function coatFor(state) {
    let coat = coatCache.get(state);
    if (coat) return coat;
    let hash = 0;
    for (const c of String(state.seed || 'classic')) hash = (Math.imul(hash,31) + c.charCodeAt(0)) >>> 0;
    coat = globalThis.classicHeraldry && image.complete && image.naturalWidth?
      globalThis.classicHeraldry.create(state,image,data):data.coats[hash % data.coats.length];
    coatCache.set(state,coat);
    return coat;
  }
  function animated(name, t, fallback) {
    const clip = data.animations[name];
    return clip && clip[1].length ? clip[1][Math.floor(Math.max(0,t) * clip[0]) % clip[1].length] : fallback;
  }
  const gateClocks = new WeakMap();
  function portalSurface(gate, clock, elapsed) {
    if (!gate.level && !gate.collapsePending) {
      const destroying = data.animations.trollcave_surface_destroy;
      const since = elapsed - (gate.destroyedAt ?? -100);
      return since >= 0 && since < destroying[1].length / destroying[0] ?
        animated('trollcave_surface_destroy',since) : null;
    }
    const open = !!gate.open || !!gate.collapsePending;
    let timer = gateClocks.get(gate);
    if (!timer) { timer={open,start:open ? clock - 2 : -100}; gateClocks.set(gate,timer); }
    else if (timer.open !== open || clock < timer.start) {timer.open=open;timer.start=clock;}
    const transition = open ? 'trollcave_surface_open' : 'trollcave_surface_close';
    const clip = data.animations[transition], age = clock-timer.start;
    if (clip && age < clip[1].length / clip[0]) return animated(transition,age);
    return open ? animated('trollcave_surface_idle',clock,'trollcave_surface_0') : null;
  }
  function drawPrefab(g, name, options) {
    const parts = data.prefabs[name];
    if (!parts) return;
    let splash;
    for (const [original, x, y, baseScale, sy, angle, tag, fireWidth] of parts) {
      if (tag.includes('s') && !options.building || tag.includes('h') ||
          tag.includes('m') && !options.mark || tag.includes('t') && options.stump ||
          tag.includes('d') && options.ruins) continue;
      let sprite = original, rotation = angle, sx=baseScale, scaleY=sy;
      if(name==='Catapult' && original==='catapult_arm_up'){
        g.save();g.translate(6,-6);g.rotate(-options.armAngle);frame(g,original,-6,6);
        if(options.loaded && motion && poses.complete && poses.naturalWidth)motionFrame(g,5+(options.stoneVariant||0),-8,-35,16);
        g.restore();continue;
      }
      if(name==='Catapult' && original==='rope'){
        const c=Math.cos(options.armAngle),s=Math.sin(options.armAngle);
        const dx=6-4*c-19*s-x,dy=-6+4*s-19*c-y;
        sx=Math.hypot(dx,dy)/4;rotation=Math.atan2(dy,dx)*180/Math.PI;
      }
      if (tag.includes('f')) {
        if (options.charges === 0 || tag.includes('n') && !options.night) continue;
        const campfire=fireWidth>=.5;
        const phase=options.time+(options.firePhase||0)+Math.abs(x+y)*.007;
        const lamp=name==='Castle1'?campLamp:name==='ShopHammer'||name==='ShopBow'?shopLamp:null;
        if(globalThis.classicFire?.draw(g,campfire?'camp':'small',Math.round(x),Math.round(y),phase,1,1,lamp))continue;
        sprite=animated('fire_small_burn',phase,'fire_small_burn_0');
      } else if (tag.includes('u') && name === 'Portal') {
        sprite=options.surface;
        if(!sprite)continue;
      } else if (tag.includes('u') && name === 'Teleporter') {
        rotation -= options.time * 20;
      } else if (/^[123]$/.test(tag) && +tag > options.charges) continue;
      else if (options.charges > 0 && /^statues_(archer|worker)_0/.test(original)) {
        sprite = original.split('@')[0].replace(/0$/, '1');
      } else if (options.tree && original.startsWith('trees_')) {
        const variant = original.split('@')[0].replace(/_\d\d$/, '_' + options.tree);
        if (data.frames[variant]) sprite = variant;
      } else if (options.crop && /^farmland_(front|back)_potato/.test(original)) {
        sprite = original.split('_').slice(0, 3).join('_') + '_' + options.crop;
      } else if (original === 'farmhouse_wheel') {
        // The wheel starts at rest on completion. Canvas Y points down.
        if(options.building)continue;
        sprite=wheelFrame(original);
        rotation -= (options.time % 9) * 40;
      } else if (original.startsWith('stream_fall_')) {
        sprite = animated('stream_fall',options.time,'stream_fall_' + String(Math.floor(options.time * 12) % 12).padStart(2, '0'));
        splash={x,y};
      } else if (original.startsWith('castle_shield_banner_')) {
        if(name==='ShopShield' && !options.shieldStatus)continue;
        sprite = options.shieldStatus==='broken' ? options.coat.full : options.coat.empty;
        scaleY*=options.bannerHeight??1;
      } else if (original.startsWith('banner_1_pattern_')) sprite = options.coat.cloth;
      else if (original.startsWith('banner_1_emblem_')) sprite = options.coat.emblem;
      if (sx === 1 && scaleY === 1 && !rotation) {
        frame(g, sprite, x, y);
      } else {
        g.save();
        g.translate(x, y);
        if (rotation) g.rotate(rotation * Math.PI / 180);
        g.scale(sx, scaleY);
        frame(g, sprite);
        g.restore();
      }
    }
    if(splash && motion?.splash && poses.complete && poses.naturalWidth){
      const clip=motion.splash;
      const pose=clip.indices[Math.floor(options.time*clip.hz)%clip.indices.length];
      motionFrame(g,pose,splash.x-16,splash.y+1-32);
    }
  }
  function localClassicSite(g, q, x, y, t, state, campLevel, pixelsPerUnit = 40) {
    if (!image.complete || !image.naturalWidth) return false;
    const kind = q.kind, level = q.level || 0;
    const options = {time: Math.max(0, t || 0), firePhase:Math.abs(q.x||0)*.017, building: !!q.build, coat:coatFor(state),
      night:state.phase==='night' || state.phase==='dusk' || state.time<0};
    let prefab, origin = 0, direction = 1;
    if (kind === 'camp') {
      prefab = 'Castle' + level;
      options.building = state.sites?.some(b => b.kind === 'keepScaffold' && b.build > 0);
    } else if (kind === 'wall' || kind === 'tower' || kind === 'farm') {
      if(kind==='farm' && Number.isFinite(q.farmBuiltAt))
        options.time=Math.max(0,options.time-q.farmBuiltAt);
      const stem = kind === 'wall' ? 'Wall' : kind === 'tower' ? 'Tower' : 'Farmhouse';
      let shown = level;
      if (options.building) shown = q.wreckLevel || level + 1;
      prefab = stem + shown;
      if (kind === 'wall' && !level && q.wreckLevel && !q.build) prefab = 'Wall' + q.wreckLevel + ' Wreck';
      if (kind !== 'farm' && q.side < 0) direction = -1;
    } else if (kind === 'forest') {
      if (q.cleared || level < 0) return true;
      prefab = 'Tree';
      const variation = Math.abs(Math.imul(q.id || Math.round(q.x || 0), 2654435761));
      options.tree = String(1 + ((variation >>> 7) % 4)).padStart(2, '0');
      direction = (variation & 1) ? -1 : 1;
      options.stump = !level;
      options.mark = !!q.build;
    } else if (kind === 'village') {
      if (q.cleared || q.active === false) return true;
      prefab = 'Beggar Camp';
    } else if (kind === 'chest') {
      if (!level && q.chestOpenedAt===undefined) return true;
      prefab = 'Chest'; origin = .875;
    } else if (kind === 'portal') {
      if (q.converted) return true;
      options.surface=portalSurface(q,options.time,state.elapsed||0);
      prefab = level || q.collapsePending || options.surface ? 'Portal' : 'TeleporterRift';
      options.ruins=!level;
    } else if (kind === 'teleporter') {
      prefab = level || q.build ? 'Teleporter' : 'TeleporterRift';
    } else if (kind === 'stoneShrine') {
      prefab = state.stone || q.build ? 'Mason Shrine Stone' : 'Mason Shrine Wood';
    } else if (kind === 'archerStatue' || kind === 'builderStatue') {
      prefab = kind === 'archerStatue' ? 'Statue Archer' : 'Statue Worker';
      origin = .875;
      options.charges = Math.ceil((state.blessing?.[kind] || 0) / state.dayLength) || 0;
    } else if (stock[kind]) {
      if ((kind === 'scythe' && campLevel < 3) || campLevel < 1) return true;
      prefab = stock[kind][0]; origin = .875;
    } else if (kind === 'shield') {
      if (campLevel < 6) return true;
      prefab = 'ShopShield';
      const taken=q.id!=null && state.people?.some(p=>p.role==='knight' && p.shieldId===q.id);
      options.shieldStatus=taken?'taken':q.shieldBroken && !q.stock?'broken':null;
      if(taken && q.bannerRaisedAt!=null){
        const f=Math.max(0,Math.min(1,((state.frameClock??state.elapsed)-q.bannerRaisedAt)/.6));
        options.bannerHeight=f<.5?8*f**4:1-(-2*f+2)**4/2;
      }
      if (q.side < 0) direction = -1;
    } else if (kind === 'workshop') {
      if (campLevel < 4) return true;
      prefab = 'Workshop';
    } else if (kind === 'catapult') {
      if (!q.build && !level) return true;
      prefab = 'Catapult'; origin = .875;
      const base=q.crankBase||0;
      const notches=q.wind>=1?Math.ceil((68-base)/6.8):Math.max(0,Math.floor(((q.wind||0)*68-base+1e-6)/6.8));
      let degrees=base+notches*6.8;
      if(q.firing && motion){
        const tick=Math.min(70,Math.max(0,q.firing.age*60)),lo=Math.floor(tick);
        degrees=motion.armDegrees[lo]+(motion.armDegrees[Math.min(70,lo+1)]-motion.armDegrees[lo])*(tick-lo);
        // The controller blends from Ready for the first tenth of a second.
        degrees=motion.armDegrees[0]+(degrees-motion.armDegrees[0])*Math.min(1,q.firing.age/.1);
      }
      options.armAngle=degrees*Math.PI/180;
      options.loaded=q.firing?!q.firing.released:q.wind>=1;
      options.stoneVariant=q.loadedStone??((q.id||0)&1);
      if (q.side < 0) direction = -1;
    } else if (kind === 'farmField') {
      if (q.dead || !level) return true;
      prefab = 'Farmland';
      const stage = Math.max(0, Math.min(5, Math.round(((q.crop || 0)*8/12 - 3) * 5 / 3)));
      options.crop = q.decayed && q.withered ? 'decay_0' : stage === 5 ? 'harvest_0' : 'grow_' + stage;
    } else if (kind === 'keepScaffold') return true;
    else return false;
    if (!data.prefabs[prefab]) return false;
    const scale = pixelsPerUnit / 32;
    g.save();
    g.imageSmoothingEnabled = false;
    g.translate(Math.round(x), Math.round(y + (.875 - origin) * pixelsPerUnit));
    g.scale(scale * direction, scale);
    const now=state.frameClock??state.elapsed??0;
    if(kind==='chest')drawChest(g,q,now,!!level,0,0);
    else drawPrefab(g, prefab, options);
    if (stock[kind] && !q.build) {
      const [, item, first, height] = stock[kind];
      for (let i = 0; i < 4; i++) {
        if (q.toolSlots ? q.toolSlots[i] : i < q.stock)
          frame(g, item, (first + i * .2) * 32, -height * 32);
      }
    } else if (kind === 'shield' && q.stock) frame(g, options.coat.shield, 0, -55);
    else if (kind === 'camp')drawChest(g,q,now,!!state.tax,48,-28);
    g.restore();
    return true;
  }
  globalThis.localClassicSite = localClassicSite;
  globalThis.drawClassicSiegeWreck=function(g,wreck,x,y){
    if(!motion?.wreck || !image.complete || !image.naturalWidth)return;
    g.save();g.translate(Math.round(x),Math.round(y));g.scale(wreck.side*40/32,40/32);
    // Back to front, preserving the original depth when the pieces overlap.
    for(const i of [2,5,4,3,0,1]){
      const p=wreck.parts[i];if(!p)continue;
      g.save();g.translate(p.x*32,-p.y*32);g.rotate(-p.angle);frame(g,motion.wreck[i].sprite);g.restore();
    }
    g.restore();
  };
  globalThis.localClassicCoatFor = coatFor;
  globalThis.drawClassicCoatLayer=(g,sprite,x,y,scale)=>{
    g.save();g.translate(x,y);g.scale(scale,scale);frame(g,sprite);g.restore();
  };
  const items = {bow:'tools_bow',indicator:'coin_indicator', crown:'crown', crownGlow:'crown_glow',
    bagBack:'coinbag_back', bagFront:'coinbag_open', bagClosed:'coinbag_closed', bagCoin:'bagcoin'};
  let bowTexels;
  const bowAngles=new Map();
  function rotatedBow(scale,angle){
    const key=scale+','+angle;
    if(bowAngles.has(key))return bowAngles.get(key);
    const [atlasX,atlasY,w,h,left,top]=data.frames.tools_bow;
    if(!bowTexels){
      const crop=document.createElement('canvas');crop.width=w;crop.height=h;
      const ctx=crop.getContext('2d');ctx.drawImage(image,atlasX,atlasY,w,h,0,0,w,h);
      bowTexels=ctx.getImageData(0,0,w,h).data;
    }
    const radius=Math.ceil(scale*Math.hypot(Math.max(-left,w+left),Math.max(-top,h+top)));
    const result=document.createElement('canvas');result.width=result.height=2*radius;
    const ctx=result.getContext('2d'),pixels=ctx.createImageData(result.width,result.height);
    let co=Math.cos(angle),si=Math.sin(angle);
    if(Math.abs(co)<1e-12)co=0;
    if(Math.abs(si)<1e-12)si=0;
    // The original samples the centre of each destination pixel. At a positive
    // screen-space quarter turn it resolves exact column ties toward the preceding texel.
    const uBias=co===0 && si===1?-1e-9:0;
    for(let y=0;y<result.height;y++)for(let x=0;x<result.width;x++){
      const dx=x+.5-radius,dy=y+.5-radius;
      const u=Math.floor((co*dx+si*dy)/scale-left+uBias);
      const v=Math.floor((-si*dx+co*dy)/scale-top);
      if(u<0 || v<0 || u>=w || v>=h)continue;
      const source=4*(v*w+u),destination=4*(y*result.width+x);
      for(let channel=0;channel<4;channel++)pixels.data[destination+channel]=bowTexels[source+channel];
    }
    ctx.putImageData(pixels,0,0);
    if(bowAngles.size>=128)bowAngles.delete(bowAngles.keys().next().value);
    bowAngles.set(key,result);
    return result;
  }
  globalThis.localClassicItem = function(g,kind,x,y,t=0,options={}) {
    if (!image.complete || !image.naturalWidth) return false;
    let sprite = items[kind];
    if (kind === 'coin') sprite = animated('coin_spin',t,'coin_spin_0');
    if (kind === 'bagCoin') sprite = data.bagColors[Math.abs(Math.trunc(options.variant || 0)) % data.bagColors.length];
    if (!sprite) return false;
    g.save();
    const scale = (options.pixelsPerUnit ?? 40) / 32;
    g.imageSmoothingEnabled = false;
    g.translate(Math.round(x), Math.round(y));
    if(kind==='bow'){
      const stamp=rotatedBow(scale,options.angle||0),r=stamp.width/2;
      g.drawImage(stamp,-r,-r);
      globalThis.classicFire?.cover(g,stamp,0,0,2*r,2*r,-r,-r,2*r,2*r);
      g.restore();return true;
    }
    g.scale(scale,scale);
    if (options.angle) g.rotate(options.angle);
    frame(g,sprite);
    g.restore();
    return true;
  };
})();
