(() => {
  'use strict';
  const views=new WeakMap(),unit=40;
  const layers={
    fog:{max:30,lifetime:3600,fade:8,wind:1,scale:2,frames:['fog_01','fog_02','fog_03','fog_04']},
    mist:{max:25,lifetime:12,fade:2,wind:1.5,scale:1,frames:['mist_0','mist_1','mist_2']}
  };
  const hazePlanes=[{z:4},{z:2.1}];
  const pixel=v=>Math.round(v*32)/32;
  const wrap=v=>((v+16)%32+32)%32-16;
  function random(bank){
    bank.rng=(Math.imul(bank.rng,1664525)+1013904223)>>>0;
    return bank.rng/4294967296;
  }
  function spawn(bank,kind,at){
    const def=layers[kind],depth=random(bank),front=kind==='fog';
    bank.items.push({
      kind,born:at,ends:at+def.lifetime,x:pixel(32*random(bank)-16),
      y:pixel(front?-2+2.5152485*depth:.5+depth),z:(front?-5:1.5)+3*depth,
      ratio:front?(depth<.65?1.25:1):(depth<.5?1:.75),
      frame:def.frames[Math.floor(random(bank)*def.frames.length)],dir:random(bank)<.5?-1:1
    });
  }
  function move(bank,dt,cameraMotion,wind){
    for(const item of bank.items){
      item.x=wrap(item.x+(dt*wind*.75*layers[item.kind].wind-cameraMotion)*item.ratio);
    }
  }
  function update(g,eye,now,light,world){
    let bank=views.get(g);
    if(!bank || bank.world!==world || now<bank.time || now-bank.time>120){
      let rng=2166136261;
      for(const c of String(world?.seed??'classic'))rng=Math.imul(rng^c.charCodeAt(0),16777619);
      const start=Math.max(0,now-120);
      bank={world,rng:(rng^0x73c8d415)>>>0,items:[],eye,time:start,next:start};
      views.set(g,bank);
    }
    if(now===bank.time && eye===bank.eye && bank.next>now)return bank;
    const elapsed=now-bank.time,delta=(eye-bank.eye)/unit,wind=light.wind||0;
    const target={fog:Math.floor(30*light.fogDensity),mist:Math.floor(25*light.mistDensity)};
    let at=bank.time;
    while(bank.next<=now){
      const dt=bank.next-at;
      move(bank,dt,elapsed?delta*dt/elapsed:0,wind);
      at=bank.next;
      bank.items=bank.items.filter(item=>item.ends>at);
      for(const kind of ['fog','mist']){
        const active=bank.items.filter(item=>item.kind===kind && !item.retiring);
        if(active.length<target[kind])spawn(bank,kind,at);
        if(active.length>target[kind]){
          const item=active[0];
          item.retiring=true;item.ends=Math.min(item.ends,at+layers[kind].fade);
        }
      }
      bank.next+=.5;
    }
    const dt=now-at;
    move(bank,dt,elapsed?delta*dt/elapsed:delta,wind);
    bank.items=bank.items.filter(item=>item.ends>now);
    bank.time=now;bank.eye=eye;
    return bank;
  }
  function drawHaze(g,w,ground,color,riderLamp){
    if(color[3]<=0)return;
    const top=ground-2.625*unit,bottom=top+3.5*unit;
    const rgb=color.slice(0,3).map(v=>Math.round(v*255)).join(',');
    const shade=g.createLinearGradient(0,top,0,bottom);
    shade.addColorStop(0,'rgba('+rgb+',0)');
    shade.addColorStop(1,'rgba('+rgb+','+color[3]+')');
    if(riderLamp && globalThis.classicRiderLight?.haze(g,w,ground,shade,...riderLamp))return;
    g.fillStyle=shade;g.fillRect(w/2-8*unit,top,16*unit,bottom-top);
  }
  globalThis.drawClassicAtmosphere=function(g,w,ground,eye,now,light,world,pass,flame,view){
    const bank=update(g,eye,now,light,world),front=pass==='front',kind=front?'fog':'mist';
    const def=layers[kind],ambient=light.ambientColor;
    // The existing scene compositor applies this factor to everything behind the actor plane.
    const group=front?1:Math.max(.12,Math.pow(.213*ambient[0]+.715*ambient[1]+.072*ambient[2],.74));
    const lit=color=>color.map((v,i)=>i<3?Math.min(1,v*ambient[i]/group):v);
    const ink=lit(light[kind+'Color']),haze=front?null:lit(light.hazeColor);
    const riderLamp=!front && flame && [light.hazeColor,ambient,group,view,flame,now,world];
    const ordered=bank.items.filter(item=>item.kind===kind);
    if(!front)ordered.push(...hazePlanes);
    ordered.sort((a,b)=>b.z-a.z);
    for(const item of ordered){
      if(!item.kind){drawHaze(g,w,ground,haze,item.z===2.1 && riderLamp);continue;}
      const age=now-item.born,alpha=Math.max(0,Math.min(1,age/def.fade,(item.ends-now)/def.fade));
      if(!alpha || ink[3]<=0)continue;
      const x=w/2+pixel(item.x)*unit;
      if(x < -160 || x>w+160)continue;
      const rise=front?0:.1*(.5*age-.5*age*age/def.lifetime);
      const y=ground+(.875-pixel(item.y+rise))*unit;
      globalThis.drawClassicAirSprite?.(g,item.frame,ink,x,y,def.scale,item.dir,alpha);
    }
    return bank;
  };
})();
