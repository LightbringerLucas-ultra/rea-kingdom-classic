/* Heavenly bodies and both native cloud layers in Classic's 40 px/unit view. */
(() => {
  'use strict';
  const frames=globalThis.classicHeaven;
  const atlas=new Image();atlas.src=(globalThis.classicAtlasURL?.('assets/heaven.png') ?? 'assets/heaven.png');
  const tinted=new Map(),cloudTiles=new Map(),views=new WeakMap(),U=40;
  function frame(name,color){
    const [x,y,w,h]=frames[name];
    const rgb=color.slice(0,3).map(n=>Math.round(255*n));
    const key=name+':'+rgb.join(',');
    if(tinted.has(key))return tinted.get(key);
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const g=canvas.getContext('2d');
    g.fillStyle='rgb('+rgb.join(',')+')';g.fillRect(0,0,w,h);
    g.globalCompositeOperation='multiply';g.drawImage(atlas,x,y,w,h,0,0,w,h);
    g.globalCompositeOperation='destination-in';g.drawImage(atlas,x,y,w,h,0,0,w,h);
    if(tinted.size>=260)tinted.delete(tinted.keys().next().value);
    tinted.set(key,canvas);return canvas;
  }
  function cloudTile(name){
    let tile=cloudTiles.get(name);
    if(!tile){
      const [x,y,w,h]=frames[name],canvas=document.createElement('canvas');
      canvas.width=w;canvas.height=h;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(atlas,x,y,w,h,0,0,w,h);
      const pixels=ctx.getImageData(0,0,w,h);
      tile={canvas,ctx,pixels,original:pixels.data.slice()};
      cloudTiles.set(name,tile);
    }
    return tile;
  }
  function litCloud(name,base,highlight){
    const tile=cloudTile(name);
    const key=base.slice(0,3).concat(highlight.slice(0,3)).map(v=>Math.round(v*4096)).join(',');
    if(key!==tile.key){
      const src=tile.original,out=tile.pixels.data;
      for(let i=0;i<src.length;i+=4){
        // The atlas already stores the cloud material's final coverage. Its
        // remaining transparency sets the strength of the rim light at each texel.
        const rim=255-src[i+3];
        for(let channel=0;channel<3;channel++)
          out[i+channel]=src[i+channel]*base[channel]+rim*highlight[channel];
      }
      tile.ctx.putImageData(tile.pixels,0,0);
      tile.key=key;
    }
    return tile.canvas;
  }
  // The backlit edge disappears behind another cloud as seen from the
  // light, not as seen by the player. Classic uses a perspective depth view
  // looking in the opposite direction from its orthographic game camera.
  const focal=128/Math.tan(Math.PI/12),shadowZ=60.31;
  function depthField(bank,height){
    const pixels=bank.depth??=new Float32Array(512*256);
    pixels.fill(20);
    const angle=Math.atan2(5.5-height,18.31);
    return {pixels,height,sin:Math.sin(angle),cos:Math.cos(angle)};
  }
  function castCloud(field,name,c,opacity){
    if(opacity<.5)return;
    const {pixels,height,sin,cos}=field, dz=shadowZ-c.z;
    const [, ,w,h,l,t]=frames[name],scale=c.magnitude/32;
    const source=cloudTile(name).original;
    const projectY=dy=>128-focal*(cos*dy-sin*dz)/(sin*dy+cos*dz);
    const top=projectY(c.y-height+t*scale);
    const bottom=projectY(c.y-height+(t-h)*scale);
    const endY=Math.min(256,Math.ceil(bottom-.5)),dir=c.dir;
    for(let j=Math.max(0,Math.ceil(top-.5));j<endY;j++){
      const v=(127.5-j)/focal;
      const depth=dz/(cos-v*sin);
      const sy=Math.floor(t-(height+depth*(sin+v*cos)-c.y)/scale);
      const x0=256-(c.x-l*scale*dir)*focal/depth;
      const step=-scale*dir*focal/depth,x1=x0+w*step;
      const endX=Math.min(512,Math.ceil(Math.max(x0,x1)-.5)),base=j*512;
      for(let i=Math.max(0,Math.ceil(Math.min(x0,x1)-.5));i<endX;i++){
        const sx=Math.floor((i+.5-x0)/step);
        if(source[(sy*w+sx)*4+3] && depth<pixels[base+i])pixels[base+i]=depth;
      }
    }
  }
  function shadedCloud(field,name,c,base,highlight){
    const tile=cloudTile(name), [, ,w,h,l,t]=frames[name];
    if(!c.paint){
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      const ctx=canvas.getContext('2d');
      c.paint={canvas,ctx,image:ctx.createImageData(w,h)};
    }
    const {ctx,canvas,image}=c.paint,source=tile.original,out=image.data;
    const {pixels,height,cos,sin}=field;
    const dz=shadowZ-c.z,scale=c.magnitude/32;
    const clampY=v=>Math.max(0,Math.min(255,v));
    // Two shadow samples separated by two depth pixels soften the edge.
    for(let j=0,n=0;j<h;j++){
      const dy=c.y-height+(t-j-.5)*scale;
      const depth=sin*dy+cos*dz,inv=focal/depth;
      const y=Math.floor(128-inv*(cos*dy-sin*dz));
      const first=512*clampY(y),second=512*clampY(y-2);
      const test=(depth-.3)*20/19.7-.05;
      for(let i=0;i<w;i++,n+=4){
        const alpha=source[n+3];
        if(!alpha)continue;
        let rim=0;
        if(alpha<255){
          const x=Math.floor(256-inv*(c.x+(i+.5-l)*scale*c.dir));
          const col=Math.max(0,Math.min(511,x));
          rim=(255-alpha)*((pixels[first+col]>test?.5:0)+(pixels[second+col]>test?.5:0));
        }
        out[n+3]=alpha;
        for(let k=0;k<3;k++)out[n+k]=source[n+k]*base[k]+rim*highlight[k];
      }
    }
    ctx.putImageData(image,0,0);
    return canvas;
  }
  function sprite(g,name,color,cx,cy,magnitude=1,dir=1,alpha=1,highlight,field,c){
    if(!color || color[3]*alpha<1/255)return;
    const source=field?shadedCloud(field,name,c,color,highlight)
      :highlight?litCloud(name,color,highlight):frame(name,color);
    const f=frames[name],k=1.25*magnitude;
    g.save();g.globalAlpha=color[3]*alpha;g.translate(cx,cy);g.scale(dir,1);
    g.drawImage(source,-f[4]*k,-f[5]*k,f[2]*k,f[3]*k);g.restore();
  }
  const modulo=(v,m)=>(v%m+m)%m;
  function orbit(hour,rise,set){
    const up=modulo(set-rise,24),since=modulo(hour-rise,24);
    const angle=Math.PI*(since<up?since/up:1+(since-up)/(24-up));
    return [-4*Math.cos(angle),.5+3.5*Math.sin(angle)];
  }
  function random(bank){
    bank.rng=(Math.imul(bank.rng,1664525)+1013904223)>>>0;
    return bank.rng/4294967296;
  }
  function addCloud(bank,layer,at){
    const depth=random(bank),low=layer==='stratus';
    const x=Math.round((-16+32*random(bank))*32)/32;
    const y=low?3.5-1.5*depth:5.5+(depth<.5?-4.2472234*depth:-2.1236117-(depth-.5)*1.7527766);
    const parallax=low?.05:depth<.77?.1667:depth<1?.1:0;
    const suffix='0'+(1+Math.floor(random(bank)*(low?2:4)));
    bank.list.push({layer,x,y:Math.round(y*32)/32,z:(low?50:42)+(low?2:10)*depth,parallax,
      magnitude:low?1:2-1.5*depth,dir:random(bank)<.5?-1:1,suffix,born:at,ends:at+3600});
  }
  function update(bank,now,eye,light){
    const dt=Math.max(0,now-bank.time),dx=(eye-bank.eye)/U;
    for(const c of bank.list)c.x=modulo(c.x+((light.wind||0)*dt*.75-dx)*c.parallax+16,32)-16;
    bank.list=bank.list.filter(c=>c.ends>now);
    for(const layer of ['stratus','cumulus']){
      const desired=Math.floor(layer==='stratus'?10*light.cloudStratusDensity:160*light.cloudDensity);
      const members=bank.list.filter(c=>c.layer===layer);
      const active=members.filter(c=>!c.retiring);
      let count=active.length;
      let spare=bank.capacity[layer]-members.length;
      // A newly allocated cloud is inactive until the next half-second
      // update. Once a retired object is free it can fade in immediately.
      const steps=Math.max(1,Math.ceil(dt/.1));
      const elapsed=Math.fround(dt/steps);
      for(let step=1;step<=steps;step++){
        bank.timeout[layer]=Math.fround(bank.timeout[layer]-elapsed);
        if(bank.timeout[layer]>=0 || count===desired)continue;
        const at=bank.time+dt*step/steps;
        if(count<desired){
          if(spare){addCloud(bank,layer,at);spare--;count++;}
          else{bank.capacity[layer]++;spare++;}
        }else{
          const c=active.shift();c.retiring=true;c.ends=Math.min(c.ends,at+8);count--;
        }
        bank.timeout[layer]=.5;
      }
    }
    bank.time=now;bank.eye=eye;
  }
  function draw(g,w,ground,eye,fraction,elapsed,light,world){
    if(!frames || !light || !atlas.complete || !atlas.naturalWidth)return false;
    let bank=views.get(g);
    if(!bank || bank.world!==world || elapsed<bank.time || elapsed-bank.time>120){
      let seed=2166136261;
      for(const c of String(world?.seed??0))seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
      bank={world,rng:seed,time:Math.max(0,elapsed-100),eye,
        timeout:{stratus:0,cumulus:0},capacity:{stratus:0,cumulus:0},list:[]};views.set(g,bank);
    }
    update(bank,elapsed,eye,light);
    const hour=modulo(5+24*fraction,24);
    const bodies=[];
    let lightHeight=-Infinity;
    for(const [name,rise,set] of [['sun',6.5,21.5],['moon',22.5,4.5]]){
      const [u,v]=orbit(hour,rise,set);
      lightHeight=Math.max(lightHeight,v*.5);
      const x=w/2+u*U,y=ground+(.875-v)*U;
      sprite(g,name,light[name+'Tint'],x,y);
      for(const z of [50.02,47.66])bodies.push({z,x,y,name});
    }
    const ordered=[...bank.list,...bodies].sort((a,b)=>b.z-a.z);
    const shaded=tint=>tint.map((v,i)=>i<3?v*light.ambientColor[i]:v);
    const stratusInk=shaded(light.cloudStratusColor),cumulusInk=shaded(light.cloudBaseColor);
    const unlit=[0,0,0];
    const shadows=bank.list.length && light.cloudHighlightColor.slice(0,3).some(v=>v>0)
      ?depthField(bank,lightHeight):null;
    for(const c of bank.list){
      const low=c.layer==='stratus';
      c.name=(low?'clouds_stratus_':'clouds_')+c.suffix;
      c.fade=Math.min(1,(elapsed-c.born)/8,(c.ends-elapsed)/8);
      if(shadows)castCloud(shadows,c.name,c,(low?stratusInk:cumulusInk)[3]*c.fade);
    }
    for(const c of ordered){
      if(!c.layer){
        g.save();g.globalCompositeOperation='lighter';
        sprite(g,'sun_glow',light[c.name+'GlowColor'],c.x,c.y);g.restore();
        continue;
      }
      const low=c.layer==='stratus';
      const x=w/2+c.x*U,y=ground+(.875-c.y)*U;
      if(x < -165 || x>w+165)continue;
      sprite(g,c.name,low?stratusInk:cumulusInk,x,y,c.magnitude,c.dir,c.fade,
        low?unlit:light.cloudHighlightColor,low?null:shadows,c);
    }
    return true;
  }
  globalThis.drawClassicHeaven=draw;
  globalThis.drawClassicAirSprite=function(g,name,color,x,y,magnitude,dir,alpha,highlight){
    if(!frames?.[name] || !atlas.complete || !atlas.naturalWidth)return false;
    sprite(g,name,color,x,y,magnitude,dir,alpha,highlight);return true;
  };
})();
