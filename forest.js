/* Tree, RandomizeTree and RandomizeSprite in Classic build 1062187. */
(() => {
  const fallCurves=typeof module!=='undefined' && module.exports
    ? require('./assets/forest-fall.js') : globalThis.classicForestFall;
  const leafFrames=typeof module!=='undefined' && module.exports
    ? require('./assets/forest-leaves.js') : globalThis.classicForestLeaves;
  const backTint = [172,172,185];
  const profiles = new WeakMap();
  // Serialized offsets of the four leaf transforms on the Tree prefab.
  const leafDepth=[-.20000004768371582,-.3999999761581421,-.6000000238418579,-.7999999523162842];
  let texture,leafTexture;
  if (typeof Image !== 'undefined') {
    texture = new Image();
    texture.src = globalThis.classicAtlasURL?.('assets/classic-scenery.png') || 'assets/classic-scenery.png';
    leafTexture=new Image();
    leafTexture.src=globalThis.classicAtlasURL?.('assets/forest-leaves.png') || 'assets/forest-leaves.png';
  }
  function profile(site, seed) {
    const cached = profiles.get(site);
    if (cached && cached.seed === seed && cached.appearance === site.classicTreeAppearance) return cached.visual;
    // Appearance belongs to a single tree for its entire life, including its stump.
    let value = 2166136261;
    for (const c of String(seed) + '/' + (site.id ?? site.x)) {
      value = Math.imul(value ^ c.charCodeAt(0),16777619);
    }
    function pick() {
      value = (value + 0x6d2b79f5) >>> 0;
      let h = Math.imul(value ^ (value >>> 15),1 | value);
      h ^= h + Math.imul(h ^ (h >>> 7),61 | h);
      return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
    }
    const back = pick() >= .5;
    const visual = {back, z:(back ? 1.6 : .01) + .01*pick(),
      variant:1+Math.floor(pick()*4),direction:pick()<.5 ? 1 : -1,
      fallDirection:pick()<.5 ? 'left' : 'right'};
    const observed=site.classicTreeAppearance;
    if(observed){
      visual.back=observed.z>1;
      visual.z=observed.z;
      visual.variant=observed.variant;
      visual.direction=observed.direction;
      visual.moss=observed.moss;
    }
    profiles.set(site,{seed,appearance:observed,visual});
    return visual;
  }
  function fallPose(direction,age) {
    const curve=fallCurves[direction];
    const frame=Math.min(curve.length-1,Math.max(0,age*60));
    const i=Math.floor(frame),fraction=frame-i;
    const a=curve[i],b=curve[Math.min(i+1,curve.length-1)];
    const angle=(a[0]+fraction*(b[0]-a[0]))*Math.PI/180000;
    const slide=(a[1]+fraction*(b[1]-a[1]))/10000;
    const sin=Math.sin(angle),cos=Math.cos(angle);
    // The model hinges 36 source pixels above its origin. The canopy
    // also slides briefly along the trunk at the moment of impact.
    const dx=-1.125*sin,dy=1.125*(1-cos);
    return {angle,dx,dy,leafX:dx-cos*slide,leafY:dy+sin*slide,
      alpha:Math.max(0,Math.min(1,4-age)),mark:age<3};
  }
  function parts(site, visual, elapsed) {
    if (site.cleared || site.level<0) return [];
    const falling=!site.level && Number.isFinite(site.fellAt) && Number.isFinite(elapsed);
    const age=falling ? 4+elapsed-site.fellAt : 0;
    if (falling && age>=4) return [];
    const pose=falling ? fallPose(visual.fallDirection,age) : null;
    const suffix = String(visual.variant).padStart(2,'0');
    function layer(type,dz,sprite,direction=visual.direction) {
      const z=visual.moss===undefined?visual.z+dz:Math.fround(visual.z+dz);
      const part={x:site.x,z,sprite:sprite || 'trees_'+type+'_'+suffix,direction,back:visual.back};
      if (pose) {
        part.alpha=pose.alpha;
        if (type!=='stump') {
          const leaf=type.startsWith('leaves');
          part.angle=pose.angle;part.dx=leaf ? pose.leafX : pose.dx;part.dy=leaf ? pose.leafY : pose.dy;
        }
      }
      return part;
    }
    const list = [layer('stump',0)];
    if (!site.level && !pose) return list;
    list.push(layer('trunk',0));
    // The mark has no RandomizeSprite. Its transform inherits the prefab's fixed -X scale.
    if (pose ? pose.mark : site.build) list.push(layer('mark',-.001,'trees_mark_01',-1));
    for (let i=1;i<=4;i++) list.push(layer('leaves'+i,visual.moss===undefined?-.2*i:leafDepth[i-1]));
    // In Classic the renderer begins disabled. RandomizeSprite may disable it
    // a second time but cannot enable it. Keep its selected frame for editable art.
    if(visual.moss && !site.build && !pose)list.push(layer('moss',Math.fround(-.01)));
    if (pose) {
      const frame=leafFrames[visual.fallDirection][Math.floor(age*30+1e-7)];
      if (frame)list.push({x:site.x,z:visual.z-1.7,sprite:'fallingLeaves',leafFrame:frame,direction:1});
    }
    return list;
  }
  function sorted(sites,visualFor,elapsed) {
    return sites.flatMap(q=>parts(q,visualFor(q),elapsed)).sort((a,b)=>b.z-a.z);
  }
  function visible(state,cam,width) {
    return sorted(state.sites.filter(q=>{
      if(q.kind!=='forest' || q.cleared) return false;
      const reach=!q.level && Number.isFinite(q.fellAt) ? 280 : 80;
      return q.x>=cam-reach && q.x<=cam+width+reach;
    }),q=>profile(q,state.seed),state.elapsed);
  }
  const tints = new Map();
  function tinted(sprite,frame) {
    if (tints.has(sprite)) return tints.get(sprite);
    const [sx,sy,w,h] = frame;
    const tile = document.createElement('canvas');
    tile.width=w;tile.height=h;
    const ctx=tile.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(texture,sx,sy,w,h,0,0,w,h);
    const data=ctx.getImageData(0,0,w,h);
    for(let i=0;i<data.data.length;i+=4)for(let c=0;c<3;c++)data.data[i+c]*=backTint[c]/255;
    ctx.putImageData(data,0,0);tints.set(sprite,tile);
    return tile;
  }
  function draw(g,layers,cam,foot,pixelsPerUnit=40) {
    if (!texture?.naturalWidth || !globalThis.ClassicSceneryData) return false;
    const scale=pixelsPerUnit/32;
    g.save();g.imageSmoothingEnabled=false;
    for(const item of layers) {
      const f=item.leafFrame || globalThis.ClassicSceneryData.frames[item.sprite];
      if (!f || (item.leafFrame && !leafTexture?.naturalWidth)) continue;
      g.save();
      g.translate(Math.round((item.x-cam)/scale)*scale,Math.round(foot/scale)*scale);
      if(item.angle!==undefined) {
        g.translate(item.dx*pixelsPerUnit,-item.dy*pixelsPerUnit);g.rotate(item.angle);
      }
      if(item.alpha!==undefined)g.globalAlpha*=item.alpha;
      g.scale(scale*item.direction,scale);
      if(item.back)g.drawImage(tinted(item.sprite,f),f[4],f[5]);
      else g.drawImage(item.leafFrame?leafTexture:texture,f[0],f[1],f[2],f[3],f[4],f[5],f[2],f[3]);
      g.restore();
    }
    g.restore();
    return true;
  }
  const forest={profile,fallPose,parts,sorted,visible,draw,ready:()=>!!texture?.naturalWidth && !!leafTexture?.naturalWidth};
  globalThis.classicForest=forest;
  if (typeof module!=='undefined' && module.exports) module.exports=forest;
})();
