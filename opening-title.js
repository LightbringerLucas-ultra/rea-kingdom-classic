/* The opening stone inscription is a scenery prop inside the PlayerSpawn block. */
(() => {
  'use strict';
  const data=globalThis.ClassicOpeningTitle, box=globalThis.planck;
  const atlas=new Image(), timelines=new WeakMap();
  atlas.src=(globalThis.classicAtlasURL?.('assets/opening-title.png') ?? 'assets/opening-title.png');
  const dustImage=new Image(),dustSheet=document.createElement('canvas');
  dustImage.onload=()=>{
    dustSheet.width=32;dustSheet.height=8;
    const ctx=dustSheet.getContext('2d');
    ctx.drawImage(dustImage,0,0);ctx.globalCompositeOperation='source-in';
    ctx.fillStyle='#d2d2d2';ctx.fillRect(0,0,32,8);
  };
  dustImage.src=globalThis.classicAtlasURL?.('assets/opening-dust.png') ?? 'assets/opening-dust.png';
  const step=.02;
  const colliderOff=32.2, expired=colliderOff+20+1;

  function visualRandom(sim){
    sim.noise=(Math.imul(1664525,sim.noise)+1013904223)>>>0;
    return sim.noise/4294967296;
  }

  function cameraOffset(sim,age){
    const tween=sim?.shake;
    if(!tween || age<tween.start || age>=tween.start+1)return null;
    const elapsed=age-tween.start;
    let last={time:0,x:tween.x,y:tween.y};
    for(const key of tween.keys){
      if(elapsed<=key.time){
        const p=(elapsed-last.time)/(key.time-last.time);
        return {x:last.x+(key.x-last.x)*p,y:last.y+(key.y-last.y)*p};
      }
      last=key;
    }
    return null;
  }

  function shake(sim,pivot){
    const current=cameraOffset(sim,sim.age);
    const x=current?.x||0,y=current?.y||0;
    if(Math.hypot(pivot.x-sim.cameraX-x,pivot.y-sim.cameraY-y)>=6)return;
    // DOTween.Shake stores twenty progressively longer segments and returns to its origin.
    const keys=[],strength=.1875,radians=Math.PI/180;
    let angle=visualRandom(sim)*360,time=0;
    for(let i=0;i<20;i++){
      time+=(i+1)/210;
      if(i===19){keys.push({time:1,x,y});break;}
      if(i)angle+=180+(visualRandom(sim)*2-1)*30;
      const tilt=(visualRandom(sim)*2-1)*30*radians;
      const magnitude=strength*Math.SQRT2*(1-i/20),limit=strength*(1-i/20);
      const dx=Math.cos(tilt)*Math.cos(angle*radians)*magnitude;
      const dy=Math.sin(angle*radians)*magnitude;
      const dz=Math.sin(tilt)*Math.cos(angle*radians)*magnitude;
      const kx=Math.min(1,limit/magnitude),ky=Math.min(1,limit/Math.hypot(dx*kx,dy,dz));
      keys.push({time,x:x+dx*kx,y:y+dy*ky});
    }
    sim.shake={start:sim.age,x,y,keys};
  }

  function startDebris(seed) {
    const world=new box.World(box.Vec2(0,-15));
    // main.unity's Ground box has centre y=.43 and height .875.
    const floor=world.createBody({position:box.Vec2(0,.43-data.height)});
    floor.createFixture(box.Box(100,.875/2),{friction:.2,filterCategoryBits:1,filterMaskBits:6});
    const sim={world,age:0,landed:new Set(),pieces:[],puffs:[],noise:seed>>>0};
    const pairs=new Map();
    for(const layer of data.layers){
      const category=layer.layer===19?4:2;
      const body=world.createKinematicBody({linearDamping:.5,angularDamping:.2,gravityScale:layer.gravity});
      const piece={id:sim.pieces.length+1,body,layer,category,fixtures:[],dynamic:false,active:layer.collide===0,landed:null};
      body.setUserData(piece);
      const area=layer.polys.reduce((sum,poly)=>sum+Math.abs(poly.reduce((area,[x,y],i)=>{
        const [nx,ny]=poly[(i+1)%poly.length];return area+x*ny-y*nx;
      },0))/2,0);
      for(const poly of layer.polys){
        piece.fixtures.push(body.createFixture(box.Polygon(poly.map(([x,y])=>box.Vec2(x,y))),{
          density:layer.mass/area,friction:.8,restitution:.2,
          filterCategoryBits:category,filterMaskBits:piece.active?(1|category):0
        }));
      }
      sim.pieces.push(piece);
    }
    function changeContact(contact,begin){
      const a=contact.getFixtureA().getBody().getUserData(),b=contact.getFixtureB().getBody().getUserData();
      const i=a?.id||0,j=b?.id||0,key=Math.min(i,j)*64+Math.max(i,j);
      const previous=pairs.get(key)||0,count=previous+(begin?1:-1);
      if(count>0)pairs.set(key,count);else pairs.delete(key);
      // A single Unity PolygonCollider can require several convex Planck fixtures.
      if(!begin || previous)return;
      const point=contact.getWorldManifold(null)?.points[0];
      for(const p of [a,b]){
        if(!p?.dynamic)continue;
        if(p.layer.dust && point){
          const motes=[];
          for(let n=0;n<4;n++)motes.push({x:point.x,y:point.y,vx:visualRandom(sim)*2-1,vy:visualRandom(sim)*1.5-.5});
          sim.puffs.push({at:sim.age,last:sim.age,motes});
        }
        if(!a || !b){
          if(p.layer.shake)shake(sim,p.body.getPosition());
          if(p.landed===null)sim.landed.add(p);
        }
      }
    }
    world.on('begin-contact',c=>changeContact(c,true));
    world.on('end-contact',c=>changeContact(c,false));
    return sim;
  }

  function advance(sim,age){
    while(sim.age+step<=age+1e-7){
      sim.age+=step;
      for(const p of sim.pieces){
        const {layer}=p;
        if(!p.dynamic && layer.drop!==null && sim.age+1e-7>=layer.drop){
          p.dynamic=true;p.body.setDynamic();
        }
        if(!p.active && layer.collide!==null && sim.age+1e-7>=layer.collide){
          p.active=true;
          for(const f of p.fixtures)f.setFilterData({categoryBits:p.category,maskBits:1|p.category,groupIndex:0});
        }
      }
      sim.world.step(step,8,3);
      for(const p of sim.landed){
        p.landed=sim.age;
        if(!p.layer.keepCollider)for(const f of p.fixtures)f.setFilterData({categoryBits:p.category,maskBits:1,groupIndex:0});
      }
      sim.landed.clear();
      if(sim.age>colliderOff && sim.age-step<=colliderOff){
        for(const p of sim.pieces)for(const f of p.fixtures)
          f.setFilterData({categoryBits:p.category,maskBits:0,groupIndex:0});
      }
    }
    sim.puffs=sim.puffs.filter(p=>age-p.at<2);
    for(const puff of sim.puffs){
      // PlaygroundParticlesC.ThreadedCalculations, in native update order.
      const dt=age-puff.last;if(dt<=0)continue;
      const drag=Math.max(0,1-3*dt);
      for(const mote of puff.motes){
        mote.vx*=drag;mote.vy=(mote.vy-.2*dt)*drag;
        mote.x+=mote.vx*dt;mote.y+=mote.vy*dt;
      }
      puff.last=age;
    }
  }

  function titleAt(s,cam,width){
    const intro=s.intro;
    if(!intro || !Number.isFinite(intro.barrierX))return null;
    const x=intro.barrierX+(4+data.positionFromSpawn)*40,t=s.elapsed||0;
    let record=timelines.get(s);
    if(!record || t<record.last){
      record={start:intro.clockStarted && Number.isFinite(intro.clockAt)?intro.clockAt:null,
        nextScan:Math.floor(t),last:t,sim:null};
      timelines.set(s,record);
    }
    record.last=t;
    // Title.Scan runs once per second and tests the player layer up to 10 units
    // on either side. This private visual state never advances the game's RNG.
    if(record.start===null && t>=record.nextScan){
      record.nextScan=Math.floor(t)+1;
      if(Math.abs(s.player.x-x)<=10*40)record.start=t;
    }
    const age=record.start===null?0:t-record.start;
    const visible=x>=cam-245 && x<=cam+width+245;
    if(age>=2 && age<expired && box){
      record.sim??=startDebris(Math.round(x));
      record.sim.cameraX=(cam+width/2-x)/40;
      record.sim.cameraY=1.875-data.height;
      advance(record.sim,age);
    }else if(age>=expired)record.sim=null;
    return {visible,record,age,x};
  }

  globalThis.classicOpeningShake=function(s,cam,width){
    const title=titleAt(s,cam,width);
    return title?cameraOffset(title.record.sim,title.age):null;
  };

  globalThis.drawClassicOpeningTitle=function(g,s,cam,ground,width){
    if(!atlas.complete || !atlas.naturalWidth)return false;
    const title=titleAt(s,cam,width);
    if(!title)return false;
    if(!title.visible)return true;
    const {x,age,record}=title;
    const scale=40/data.ppu;
    g.save();g.imageSmoothingEnabled=false;g.scale(scale,scale);
    g.translate(Math.round((x-cam)/scale),Math.round(ground/scale+(.875-data.height)*data.ppu));
    for(const [i,layer] of data.layers.entries()){
      if(age>=expired && layer.drop!==null)continue;
      const p=record.sim?.pieces[i];
      const opacity=p?.landed==null?1:Math.max(0,Math.min(1,21-(age-p.landed)));
      if(!opacity)continue;
      g.save();
      if(p?.dynamic){
        const pos=p.body.getPosition();g.translate(pos.x*data.ppu,-pos.y*data.ppu);
        g.rotate(-p.body.getAngle());
      }
      g.globalAlpha*=opacity;
      const [sx,sy,w,h,dx,dy]=layer.sprite;
      g.drawImage(atlas,sx,sy,w,h,dx,dy,w,h);
      g.restore();
    }
    if(dustSheet.width===32)for(const puff of record.sim?.puffs||[]){
      const t=age-puff.at,u=t/2;
      if(u<0 || u>=1)continue;
      g.save();g.globalAlpha*=Math.min(1,u/.132,(1-u)/.238);
      for(const mote of puff.motes){
        const x=mote.x*data.ppu,y=-mote.y*data.ppu;
        g.drawImage(dustSheet,Math.floor(u*4)*8,0,8,8,Math.round(x)-4,Math.round(y)-4,8,8);
      }
      g.restore();
    }
    g.restore();
    return true;
  };
})();
