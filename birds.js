/* Bird and BirdsShrub from the Classic forest. Flocks only affect the scene. */
(() => {
  'use strict';
  const unit=40,capacity=6,scanPeriod=.2,spawnPeriod=20;
  const frames=globalThis.classicBirdFrames;
  let atlas;
  if(typeof Image!=='undefined' && frames){atlas=new Image();atlas.src=frames.image;}
  const flocks=new WeakMap(),layouts=new Map();

  function randomSource(seed){
    let n=2166136261;
    for(const c of seed)n=Math.imul(n^c.charCodeAt(0),16777619);
    return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
  }
  function makeBird(shrub,now,initial){
    const r=shrub.random;
    const wait=initial?.[0]??2+5*r(),dx=initial?.[1]??r()-.5,dy=initial?.[2]??1.1+.4*r();
    return {x:shrub.x+dx*unit,y:shrub.y+dy*unit,dir:1,animation:now,turn:now+wait};
  }
  function scatter(shrub,now){
    let perched=false;
    for(const bird of shrub.birds){
      if(bird.flyAt!=null)continue;
      const angle=Math.PI*(.2+.6*shrub.random()),speed=(5+shrub.random())*unit;
      bird.flyAt=now;bird.animation=now;bird.vx=Math.cos(angle)*speed;bird.vy=Math.sin(angle)*speed;
      bird.dir=Math.sign(bird.vx)||1;bird.last=now;perched=true;
    }
    if(perched)shrub.spawnAt=now+3*spawnPeriod;
  }
  function identity(s){return s.seed+'|'+s.width+'|'+s.campX;}
  function install(s,anchors,now){
    const shrubs=anchors.map(p=>{
      const shrub={x:p.x,y:p.y,sprite:p.sprite,scale:p.scale,foliage:p.foliage,random:randomSource(s.seed+'|bird|'+p.x),birds:[],
        scanAt:now+scanPeriod,spawnAt:now+spawnPeriod};
      for(let i=0;i<capacity;i++)shrub.birds.push(makeBird(shrub,now,p.initial?.[i]));
      return shrub;
    });
    flocks.set(s,{shrubs,last:now});return shrubs;
  }
  function configure(s,anchors){
    // Native menu loads recreate Bird instances. Match restored shrubs against the
    // surviving ForestItem footprints, so a cleared forest stays clear after loading.
    const saved=anchors.map(p=>({x:p.x,y:p.y,sprite:p.sprite,scale:p.scale,left:p.foliage.left,right:p.foliage.right,initial:p.initial}));
    if(layouts.size>=12 && !layouts.has(identity(s)))layouts.delete(layouts.keys().next().value);
    layouts.set(identity(s),saved);return install(s,anchors,s.elapsed);
  }
  function restore(s){
    const id=identity(s);
    if(!layouts.has(id) && typeof globalThis.ClassicGame==='function')new globalThis.ClassicGame(s.seed);
    const rows=layouts.get(id)||[],live=new Map((s.forestFoliage||[]).map(f=>[f.left+'|'+f.right,f]));
    const anchors=rows.map(p=>({...p,foliage:live.get(p.left+'|'+p.right)})).filter(p=>p.foliage);
    install(s,anchors,s.elapsed);
  }
  function advance(s){
    if(!flocks.has(s))restore(s);
    const state=flocks.get(s),now=s.elapsed;
    if(now<=state.last+1e-8)return state.shrubs;
    if(state.foliage!==s.forestFoliage || state.count!==s.forestFoliage?.length){
      state.foliage=s.forestFoliage;state.count=s.forestFoliage?.length;state.members=new Set(s.forestFoliage||[]);
    }
    const live=state.members??new Set();
    for(const shrub of state.shrubs){
      if(!shrub.removed && !live.has(shrub.foliage)){shrub.removed=true;scatter(shrub,now);}
      if(!shrub.removed && now+1e-8>=shrub.scanAt){
        shrub.scanAt=now+scanPeriod;
        const nearby=x=>Math.abs(x-shrub.x)<=5*unit;
        if(s.player.moving && nearby(s.player.x) ||
           s.animals.some(a=>a.kind==='deer' && a.mode==='run' && nearby(a.x)))scatter(shrub,now);
        else if(now+1e-8>=shrub.spawnAt && shrub.birds.filter(b=>b.flyAt==null).length<capacity){
          shrub.birds.push(makeBird(shrub,now));shrub.spawnAt=now+spawnPeriod;
        }
      }
      for(const bird of shrub.birds){
        if(bird.flyAt!=null){
          while(bird.last+1/30<=now+1e-8 && bird.last<bird.flyAt+5){
            bird.x+=bird.vx/30;bird.y+=bird.vy/30;
            bird.vx=bird.vx*.99+(.4*shrub.random()-.2)*unit;
            bird.vy=bird.vy*.99+(.4*shrub.random()-.2)*unit;bird.last+=1/30;
          }
        }else if(now>=bird.turn){
          bird.dir*=-1;bird.animation=now;bird.turn=now+2+5*shrub.random();
        }
      }
      shrub.birds=shrub.birds.filter(b=>b.flyAt==null || now<b.flyAt+5);
    }
    state.shrubs=state.shrubs.filter(q=>!q.removed||q.birds.length);
    state.last=now;return state.shrubs;
  }
  function draw(g,s,cam,ground,visible){
    const shrubs=advance(s);
    if(!atlas?.complete || !atlas.naturalWidth)return;
    function sprite(id,x,y,facing){
      const [,dx,dy,w,h]=frames.frames[id],scale=unit/32;
      g.save();g.translate(Math.round(x-cam),Math.round(ground+.875*unit-y));g.scale(facing,1);
      g.drawImage(atlas,frames.stride*id,0,w,h,dx*scale,dy*scale,w*scale,h*scale);g.restore();
    }
    for(const shrub of shrubs){
      if(!shrub.removed && visible(shrub.x) && frames.shrubs[shrub.sprite]!=null)
        sprite(frames.shrubs[shrub.sprite],shrub.x,shrub.y,shrub.scale);
      for(const bird of shrub.birds){
        if(!visible(bird.x))continue;
        const clip=bird.flyAt==null?frames.clips.idle:frames.clips.fly;
        const tick=Math.max(0,Math.floor((s.elapsed-bird.animation)*clip.rate+1e-6))%clip.frames.length;
        sprite(clip.frames[tick],bird.x,bird.y,bird.dir);
      }
    }
  }
  globalThis.classicBirds={configure,advance,draw};
})();
