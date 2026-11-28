/* Habitat and movement from the Classic scene. Positions use 40 pixels per unit. */
(() => {
  'use strict';
  const U=40, STEP=U/2, GRASS_TIME=15;
  // Ecology has its own reproducible draw stream so a rabbit's hop doesn't
  // change the night chosen for the next attack. Its state is part of the save.
  function draw(f) {
    f.rng=(Math.imul(f.rng,1664525)+1013904223)>>>0;
    return f.rng/4294967296;
  }
  const between=(f,min,max)=>min+(max-min)*draw(f);
  const frameTime=g=>g.state.frameClock??g.state.elapsed;
  const firstGrowth=f=>Math.fround(Math.fround(draw(f))*GRASS_TIME);
  const index=x=>Math.round(x/STEP);
  const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
  function cells(g) {
    if(!g._grassIndex)g._grassIndex=new Map(g.state.fauna.grass.map(c=>[index(c.x),c]));
    return g._grassIndex;
  }
  // GAPS uses world coordinates. A growing patch probes only its central quarter-unit,
  // whereas a newly activated structure tests the existing patch's entire collider.
  const gapHalf={bow:1.25,hammer:1.25,scythe:1.25,wall:.75,farm:2,farmField:1};
  function buildingGaps(g) {
    const gaps=[];
    for(const b of g.state.sites){
      if(b.kind==='camp'){
        gaps.push({x:b.x,half:2,starts:false});
        if(b.level>=4)gaps.push({x:b.x-11.5*U,half:2.5,starts:true});
      } else if(gapHalf[b.kind] && !b.dead && (b.kind==='farmField' || (b.level && !b.build))){
        gaps.push({x:b.x,half:gapHalf[b.kind],starts:b.kind!=='farmField'});
      }
    }
    return gaps;
  }
  function intersects(x,area,full) {
    const left=full?x-.05*U:x+.25*STEP;
    const right=full?x+.55*U:x+.75*STEP;
    return left<=area.x+area.half*U+.02*U && right>=area.x-area.half*U-.02*U;
  }
  function plantable(g,key,gaps=buildingGaps(g)) {
    const s=g.state,x=key*STEP;
    if(x<=(s.westLimit??0) || x>=(s.eastLimit??s.width))return false;
    // Grass checks the middle quarter-unit of the proposed patch against the forest.
    const left=x+.25*STEP, right=x+.75*STEP;
    if(s.groves.some(r=>left<=r.right+.02*U && right>=r.left-.02*U))return false;
    if(s.sites.some(b=>b.level && (b.kind==='teleporter' || b.kind==='portal') && Math.abs(x-b.x)<22))return false;
    return !gaps.some(area=>intersects(x,area,false));
  }
  function sow(g,key) {
    const f=g.state.fauna, map=cells(g);
    if(map.has(key) || !plantable(g,key))return false;
    const cell={x:key*STEP,stage:0,next:frameTime(g)+firstGrowth(f),tall:false};
    map.set(key,cell);f.grass.push(cell);return true;
  }
  // Synthetic and legacy layouts fill their connected patches at construction.
  function shapeInitial(g) {
    const f=g.state.fauna, sorted=[...f.grass].sort((a,b)=>a.x-b.x);
    let left=0,adjacent=-Infinity;
    for(const c of sorted) {
      if(c.x-adjacent!==STEP)left=0;
      c.stage=Math.min(7,++left);adjacent=c.x;
    }
    let right=0;adjacent=Infinity;
    for(let i=sorted.length-1;i>=0;i--) {
      const c=sorted[i];
      if(adjacent-c.x!==STEP)right=0;
      c.stage=Math.min(c.stage,++right);adjacent=c.x;
      if(c.stage<7)c.tall=false;
    }
  }
  function habitatKey(g) {
    // Recheck grass exclusion only when the woodland or built footprint changes.
    const s=g.state;
    return s.groves.map(r=>r.key+':'+r.left+':'+r.right).join('|')+';'+s.sites
      .filter(b=>b.level && ['camp','farm','farmField','wall','tower','teleporter','portal','bow','hammer','scythe'].includes(b.kind))
      .map(b=>b.id).join(',');
  }
  function init(g,positions,generatedGrass,herds) {
    const s=g.state;
    if(s.fauna)return;
    const seeds=positions || [4,-6,-25,17].map(v=>g.center+v*U)
      .concat(s.sites.filter(b=>b.kind==='steed').map(b=>b.x));
    s.fauna={rng:(s.rng^0x723a5ef1)>>>0,grass:[],herds:[],nextColony:1,nextScan:0,populationTime:0,renderedGrowth:true};
    g._grassIndex=new Map();
    g._rabbitClumps=[];
    if(generatedGrass){
      for(const patch of generatedGrass){
        const cell={x:patch.x,variant:patch.variant,stage:patch.stage,next:frameTime(g)+firstGrowth(s.fauna),tall:false};
        g._grassIndex.set(index(cell.x),cell);s.fauna.grass.push(cell);
      }
    } else for(const x of seeds) {
      const key=index(x);
      // Explicitly placed seeds start growth on any free adjoining ground.
      for(const start of [key,key-1,key+1]) {
        if(!sow(g,start))continue;
        for(const dir of [-1,1])for(let k=start+dir;sow(g,k);k+=dir) {}
      }
    }
    if(!generatedGrass)shapeInitial(g);
    for(const {key,interval} of herds||[])s.fauna.herds.push({key,colony:'d'+s.fauna.nextColony++,interval,age:0,next:interval});
    g._faunaShape=s.fauna.habitat=habitatKey(g);
  }
  function removeGrass(g,matches) {
    const f=g.state.fauna,map=cells(g),edges=new Set();
    f.grass=f.grass.filter(c=>{
      if(!matches(c))return true;
      const k=index(c.x);map.delete(k);edges.add(k-1);edges.add(k+1);return false;
    });
    if(!edges.size)return;
    // Grass.OnDestroy disconnects the next surviving patch, then invokes its height update.
    // Removing a population controller leaves its already living rabbits in the world.
    for(const k of edges){
      const edge=map.get(k);
      if(edge){edge.stage=Math.min(edge.stage,1);edge.tall=false;}
    }
    g._grassWake=undefined;g._rabbitClumps=undefined;
  }
  function clearObstructed(g) {
    const f=g.state.fauna,signature=habitatKey(g);
    if((g._faunaShape??f.habitat)===signature)return;
    // ClearSpaceOnStart is an event. A later habitat change cannot destroy a
    // new edge patch that grew in the narrower gap between structural colliders.
    removeGrass(g,c=>{
      if(c.x<=(g.state.westLimit??0) || c.x>=(g.state.eastLimit??g.state.width))return true;
      return g.state.sites.some(b=>b.level && (b.kind==='teleporter'||b.kind==='portal') && Math.abs(c.x-b.x)<22);
    });
    g._faunaShape=f.habitat=signature;
  }
  function activateGrassArea(g,x,half) {
    const f=g.state.fauna;
    if(!f)return;
    const area={x,half},hits=f.grass.filter(c=>intersects(c.x,area,true));
    if(!hits.length)return;
    f.pendingClearGrass=[...new Set([...(f.pendingClearGrass||[]),...hits.map(c=>c.x)])];
    if(g.previousFrameClock!==undefined)f.clearAfterFrame=g.state.workerFrame;
  }
  function finishGrassRemoval(g) {
    const f=g.state.fauna;
    if(!f.pendingClearGrass || (g.previousFrameClock!==undefined && f.clearAfterFrame===g.state.workerFrame))return;
    const due=new Set(f.pendingClearGrass);delete f.pendingClearGrass;delete f.clearAfterFrame;
    removeGrass(g,c=>due.has(c.x));
  }
  function restoreBuildingEdges(g) {
    const f=g.state.fauna,map=cells(g),gaps=buildingGaps(g);
    const starting=gaps.filter(area=>area.starts);
    // ExpandGrass runs before building Start. A missing boundary patch can be
    // reached from a saved neighbour even when the building will clear it this frame.
    for(const area of starting){
      const first=Math.ceil((area.x-(area.half+.57)*U)/STEP);
      const last=Math.floor((area.x+(area.half+.07)*U)/STEP);
      for(let k=first;k<=last;k++){
        const x=k*STEP;
        if(map.has(k) || (!map.has(k-1)&&!map.has(k+1)) || !intersects(x,area,true) || !plantable(g,k,gaps))continue;
        const patch={x,variant:Math.floor(draw(f)*8),stage:0,tall:false};
        map.set(k,patch);f.grass.push(patch);
      }
    }
    return f.grass.filter(c=>starting.some(area=>intersects(c.x,area,true))).map(c=>c.x);
  }
  function growth(g,now) {
    const s=g.state,f=s.fauna,map=cells(g);
    if(now<g._grassWake)return;
    const total=f.grass.length;
    const mature=f.grass.filter(c=>c.tall);
    for(let i=0;i<total;i++) {
      const c=f.grass[i];if(c.next==null || c.next>now)continue;
      c.next=now+GRASS_TIME;
      const k=index(c.x);
      for(const n of [k-1,k+1])if(!map.has(n))sow(g,n);
      const ceiling=1+Math.min(map.get(k-1)?.stage||0,map.get(k+1)?.stage||0);
      c.stage=Math.min(7,c.stage+1,ceiling);
      if(c.tall && c.stage<7){c.tall=false;mature.splice(mature.indexOf(c),1);}
      if(c.stage<7 || c.tall || mature.some(other=>Math.abs(other.x-c.x)<8*U))continue;
      c.tall=true;c.colony='r'+f.nextColony++;mature.push(c);
      c.rabbitInterval=Math.fround(between(f,24.5,25.5));
      c.rabbitAge=0;
      c.nextRabbit=f.populationTime+c.rabbitInterval;
    }
    g._rabbitClumps=mature;
    let first=Infinity;
    for(const cell of f.grass)first=Math.min(first,cell.next);
    g._grassWake=first;
  }
  function spawnAnimal(g,kind,x,source) {
    const s=g.state, f=s.fauna;
    const dir=kind==='deer'?1:(draw(f)<.5?-1:1);
    const a={id:g.id(),kind,source,x,home:x,goal:x,dir,
      hp:kind==='deer'?2:1,mode:'idle',timer:0};
    s.animals.push(a);
  }
  function syncHerds(s,f,restart=false) {
    const active=new Set(s.groves.map(r=>r.key));
    f.herds=f.herds.filter(h=>active.has(h.key));
    for(const r of s.groves) {
      let herd=f.herds.find(h=>h.key===r.key);
      if(herd && !restart)continue;
      if(!herd){herd={key:r.key,colony:'d'+f.nextColony++};f.herds.push(herd);}
      herd.interval=Math.fround(between(f,9.5,10.5));
      herd.age=0;herd.next=f.populationTime+herd.interval;
    }
  }
  function repopulate(g,dt) {
    const s=g.state,f=s.fauna;
    if(!f || dt<=0 || s.intro?.stage==='waiting' || s.intro?.stage==='pan')return;
    const delta=Math.fround(dt),now=f.populationTime??s.elapsed;
    for(const h of f.herds) {
      // Earlier saves store the next deadline on the shared ecology clock.
      if(h.age==null)h.age=Number.isFinite(h.next)?Math.fround(clamp(h.interval-(h.next-now),0,h.interval)):0;
      h.age=Math.fround(h.age+delta);
      if(h.age<h.interval)continue;
      h.age=0;h.next=now+h.interval;
      const r=s.groves.find(r=>r.key===h.key);
      if(!r)continue;
      const width=(r.right-r.left)/U;
      if(width<=20)continue;
      const quota=Math.ceil(Math.fround(width*Math.fround(.03)));
      const count=s.animals.filter(a=>a.hp>0 && a.source===h.colony).length;
      if(count<quota)spawnAnimal(g,'deer',between(f,r.left,r.right),h.colony);
    }
  }
  function updateRabbitClumps(g,dt) {
    const s=g.state,f=s.fauna;
    if(!f || dt<=0 || s.intro?.stage==='waiting')return;
    const clumps=g._rabbitClumps??=f.grass.filter(c=>c.tall);
    const delta=Math.fround(dt);
    for(const c of clumps) {
      if(c.rabbitAge==null){
        // Older saves record the next population deadline instead of the nest's elapsed time.
        const now=f.populationTime??s.elapsed;
        c.rabbitInterval=Math.fround(c.rabbitInterval);
        c.rabbitAge=Number.isFinite(c.nextRabbit)?Math.fround(clamp(c.rabbitInterval-(c.nextRabbit-now),0,c.rabbitInterval)):0;
      }
      c.rabbitAge=Math.fround(c.rabbitAge+delta);
      if(c.rabbitAge<c.rabbitInterval)continue;
      c.rabbitAge=0;c.nextRabbit=f.populationTime+c.rabbitInterval;
      let living=0;
      for(const a of s.animals)if(a.source===c.colony && a.hp>0)living++;
      if(living<3)spawnAnimal(g,'rabbit',c.x,c.colony);
    }
  }
  function nearestThreat(g,a,close) {
    const s=g.state,radius=(close?3:5)*U;
    let best=null,distance=radius;
    const consider=p=>{const d=Math.abs(p.x-a.x);if(d<=distance){best=p;distance=d;}};
    consider(s.player);
    for(const p of s.people)if(!p.captured && (close?p.role==='archer':p.role!=='merchant' && p.role!=='vagrant'))consider(p);
    return best===s.player && !s.player.moving ? null : best;
  }
  function runDeer(g,a,sourceX,threat) {
    const s=g.state,f=s.fauna;
    a.threat=threat===s.player?'player':(threat?.id??null);
    a.threatX=sourceX;
    delete a.atGoal;
    if(!a.range) {
      const r=s.groves.reduce((best,r)=>!best || Math.max(a.x-r.right,r.left-a.x)<Math.max(a.x-best.right,best.left-a.x)?r:best,null);
      a.range=r?[r.left,r.right]:[a.x-10*U,a.x+10*U];
    }
    const [left,right]=a.range;
    if(Math.max(a.x-right,left-a.x)>4*U && draw(f)<.2) {
      a.mode='return';a.goal=between(f,left,right);a.dir=Math.sign(a.goal-a.x)||a.dir;
    } else {
      a.dir=(Math.sign(a.x-sourceX)||1)*(Math.abs(a.x-sourceX)<2.5*U?-1:1);
      a.mode='run';a.timer=between(f,3,4);
    }
  }
  // The source clip has 18 samples at 20 Hz. Unity accumulates normalized
  // animation time in single precision, independently from the rabbit's AI.
  const rabbitWalkLength=Math.fround(18*Math.fround(1/20));
  const rabbitWalkStep=Math.fround(.02/rabbitWalkLength);
  function rabbitStep(game,rabbit,dt) {
    const s=game.state,step=.02;
    rabbit.hopPhase=(rabbit.hopPhase || 0)+dt;
    rabbit.hopVelocity??=0;
    rabbit.timer??=0;
    while(rabbit.hopPhase+1e-9>=step) {
      rabbit.hopPhase=Math.max(0,rabbit.hopPhase-step);
      let speed=rabbit.hopVelocity;
      // The animator reads the preceding physics velocity, including the final slide.
      const walking=Math.abs(speed)>.01;
      const normalized=Math.fround((rabbit.hopAnimTime||0)/rabbitWalkLength);
      rabbit.hopAnimTime=walking && rabbit.hopWalking ? Math.fround(normalized+rabbitWalkStep)*rabbitWalkLength : 0;
      rabbit.hopWalking=walking;
      if(rabbit.mode==='hop') {
        const distance=(rabbit.goal-rabbit.x)/U;
        if(Math.abs(distance)<=.0625) {
          rabbit.mode='idle';
          rabbit.timer=2;
        } else {
          rabbit.dir=Math.sign(distance);
          const desired=rabbit.dir*(.3+.3*Math.min(1,Math.abs(distance)/.5));
          if((desired-speed)*rabbit.dir>0)speed=desired;
        }
      } else if(rabbit.timer<=1e-8) {
        rabbit.goal=clamp(rabbit.home+between(s.fauna,-5,5)*U,s.westLimit??0,s.eastLimit??s.width);
        rabbit.mode='hop';
      } else rabbit.timer-=step;
      // The flat-road velocity includes linear drag and the ground contact impulse.
      rabbit.hopVelocity=Math.abs(speed)<=.12 ? 0 : Math.sign(speed)*(Math.abs(speed)-.12)/1.04;
      rabbit.x=clamp(rabbit.x+rabbit.hopVelocity*step*U,s.westLimit??0,s.eastLimit??s.width);
    }
  }
  // The mover sets a speed before the 50 Hz ground contact removes 0.12
  // units/s. On a stop or a lower speed, friction slows the existing velocity.
  function deerMover(g,a,dt) {
    a.motionRemainder=(a.motionRemainder||0)+dt;
    while(a.motionRemainder>=.02-1e-10){
      a.motionRemainder-=.02;
      const velocity=a.motionVelocity||0;
      let target=0;
      if(a.mode==='return'){
        const distance=(a.goal-a.x)/U;
        if(Math.abs(distance)<=.0625)a.atGoal=true;
        if(!a.atGoal){
          a.dir=Math.sign(distance);
          target=a.dir*2.75*(.5+.5*Math.min(1,Math.abs(distance)/.5));
        }
      } else if(a.mode==='run')target=a.dir*2.75;
      else if(a.mode==='wander'||a.mode==='walk')target=a.dir*.5;
      const driven=target>0 && velocity<target || target<0 && velocity>target?target:velocity;
      a.motionVelocity=Math.sign(driven)*Math.max(0,Math.abs(driven)-.12);
      const x=a.x+a.motionVelocity*.02*U;
      a.x=clamp(x,g.state.westLimit??0,g.state.eastLimit??g.state.width);
    }
  }
  function animal(g,a,dt) {
    const s=g.state,f=s.fauna;
    if(a.hp<=0)return;
    a.timer=(a.timer||0)-dt;
    if(Number.isFinite(a.startleX)){
      const sourceX=a.startleX;
      runDeer(g,a,sourceX,sourceX===s.player.x?s.player:null);delete a.startleX;
    }
    if(a.mode==='run'||a.mode==='return'){
      if(a.mode==='return'?!a.atGoal:a.timer>0)return;
      const source=a.threat==='player'?s.player:s.people.find(p=>p.id===a.threat);
      const x=source?.x??a.threatX;
      if(Number.isFinite(x))a.dir=x<a.x?1:-1;
      a.mode='walk';a.timer=between(f,5,8);
      delete a.threat;delete a.threatX;delete a.atGoal;
      return;
    }
    a.scanIn=(a.scanIn||0)-dt;
    if(a.scanIn<=0){
      a.scanIn=.2;
      const threat=nearestThreat(g,a,true);
      if(threat){runDeer(g,a,threat.x,threat);return;}
    }
    if(a.timer<=0) {
      if(a.mode==='wander'||a.mode==='eat'||a.mode==='walk'){a.mode='look';a.timer=3.2;}
      else if(a.mode==='look' && draw(f)<.5){a.mode='eat';a.timer=between(f,3,4);}
      else {
        const alert=a.mode==='look' && nearestThreat(g,a,false);
        a.mode=alert?'walk':'wander';
        if(alert)a.dir=Math.sign(a.x-alert.x)||1;
        else if(draw(f)<.3)a.dir=-a.dir;
        a.timer=alert?between(f,5,8):between(f,3,6);
      }
    }
  }
  function attachClassicFauna(Game) {
    const proto=Game.prototype;
    proto.initializeFauna=function(seeds,grass,herds){init(this,seeds,grass,herds);};
    proto.restartFaunaAfterMenuLoad=function(){
      const s=this.state,f=s.fauna;
      // FarmlandData restores crop progress, but its first-tending flag is transient.
      for(const field of s.sites)if(field.kind==='farmField' && field.level)field.firstTendAfterLoad=true;
      s.animals=s.animals.filter(a=>a.kind!=='rabbit' && a.kind!=='deer');
      if(!f)return;
      // Only the patch transforms are present in a native menu save. Awake
      // assigns a new sprite and the level rebuilds heights from the neighbours.
      f.grass=f.grass.map(c=>({x:c.x,variant:Math.floor(draw(f)*8),stage:0,tall:false}));
      this._grassIndex=undefined;
      const retiring=restoreBuildingEdges(this);
      delete f.pendingClearGrass;delete f.clearAfterFrame;
      if(retiring.length)f.pendingClearGrass=retiring;
      shapeInitial(this);
      // Loading regenerates the forest population controllers. Their first
      // interval starts empty even if a previous herd was about to replenish.
      f.populationTime??=s.elapsed;f.herds??=[];
      syncHerds(s,f,true);
      const now=frameTime(this);
      const retiringAt=new Set(retiring);
      for(const c of f.grass)c.next=retiringAt.has(c.x)?null:now+firstGrowth(f);
      this._grassIndex=undefined;this._grassWake=undefined;this._rabbitClumps=[];
    };
    proto.grassAt=function(x){return this.state.fauna ? cells(this).get(index(x)) : null;};
    proto.clearGrassFootprints=function(site){
      if(!site || !this.state.fauna)return;
      if(site.kind==='camp' && site.level===4)activateGrassArea(this,site.x-11.5*U,2.5);
      else if(['bow','hammer','scythe'].includes(site.kind))removeGrass(this,c=>intersects(c.x,{x:site.x,half:gapHalf[site.kind]},true));
      else if(gapHalf[site.kind])activateGrassArea(this,site.x,gapHalf[site.kind]);
    };
    proto.finishGrassRemoval=function(){if(this.state.fauna)finishGrassRemoval(this);};
    proto.advanceGrass=function(now){
      if(!this.state.fauna)return;
      if(this.previousFrameClock===undefined)finishGrassRemoval(this);
      growth(this,now);
    };
    proto.advanceRabbits=function(dt) {
      updateRabbitClumps(this,dt);repopulate(this,dt);
      for(const a of this.state.animals)if(a.hp>0){
        if(a.kind==='rabbit')rabbitStep(this,a,dt);
        else deerMover(this,a,dt);
      }
    };
    proto.animalTick=function(dt,rabbitDt=dt,populationFrame=dt){
      const s=this.state;
      if(!s.fauna)init(this);
      const f=s.fauna;
      const existing=s.animals.length;
      const populationActive=s.intro?.stage!=='waiting';
      updateRabbitClumps(this,populationFrame);repopulate(this,populationFrame);
      if(populationActive)f.populationTime=(f.populationTime??s.elapsed)+dt;
      if(s.elapsed>=f.nextScan) {
        f.nextScan=s.elapsed+.25;
        clearObstructed(this);syncHerds(s,f);
      }
      if(this.previousFrameClock===undefined)this.advanceGrass(s.elapsed);
      for(let i=0;i<s.animals.length;i++){
        const a=s.animals[i];
        if(a.kind==='rabbit'){if(a.hp>0)rabbitStep(this,a,rabbitDt);}
        else if(a.hp>0 && i<existing){deerMover(this,a,rabbitDt);animal(this,a,dt);}
      }
    };
  }
  globalThis.attachClassicFauna=attachClassicFauna;
  if(typeof module!=='undefined' && module.exports)module.exports=attachClassicFauna;
})();
