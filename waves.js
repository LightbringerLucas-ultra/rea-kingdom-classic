/* Raid rules for the local Classic build 1062187. Coordinates in world pixels.
   The original director counts dates from zero. The UI labels the first day 1. */
(() => {
  'use strict';
  const kinds = ['greed', 'tough', 'floater', 'ogre', 'breeder', 'killer'];
  const hp = { greed:1, masked:4, tough:4, floater:12, ogre:20, breeder:70, killer:5000 };
  const sides = [-1,1];
  // The portal's threat scanner watches only the Player and Citizens physics layers.
  const citizenRoles=new Set(['citizen','archer','builder','farmer','knight']);
  const pixelsPerUnit = 40;
  // Each checkpoint is [input, number of units, hold-until-next?]. Between
  // continuous checkpoints the observed curves are linear. Counts round down.
  const regular = {
    greed:[[0,1.017931],[4,4],[20,20],[50,30],[120,100]],
    tough:[[0,0],[6,1],[10,3],[20,7],[35,10],[60,12],[90,16],[200,50]],
    floater:[[0,0,true],[30,1,true],[45,2,true],[60,3,true],[80,4,true],[100,5],[199.7988,10.05712]]
  };
  const blood = {
    greed:[[4,15],[14,25],[19,15],[20,0]],
    tough:[[0,0,true],[8,4],[19,10],[20,0,true],[25,25],[99,35],[120,50]],
    floater:[[0,0,true],[14,1],[18.5,2],[20,0,true],[25,3],[100,13],[120,25]],
    breeder:[[0,0,true],[20,1],[50,4],[90,6],[120,20]]
  };
  const plans = {
    regular, blood,
    recovery:{},
    collapse:{
      greed:[[0,20],[1,30],[2,40],[3,0]], tough:[[0,10],[1,15],[2,20],[3,0]],
      floater:[[0,2],[1,4],[2,6],[3,0]], breeder:[[0,0],[1,1],[2,3],[3,0]]
    },
    defense:{
      greed:[[0,1,true],[24,2,true],[54,3,true],[89,3],[200,50]],
      tough:[[0,0,true],[69,1,true],[100,1],[200,8]]
    },
    final:{
      greed:[[0,25],[75,25],[100,19]], tough:[[0,18],[100,18],[200,12]],
      floater:[[0,16],[100,16],[200,7]], breeder:[[0,5]],
      killer:[[0,4,true],[6,0]]
    },
    // The separate Killer preset exists in the build but the normal director
    // does not insert it into its regular–blood moon–recovery cycle.
    killer:{
      killer:[[0,1]],
      ogre:[[0,0,true],[18,5,true],[24,8,true],[39,9,true],[49,10,true],[59,11,true],
        [74,12,true],[89,13,true],[99,14],[199,20]]
    }
  };
  function countAt(points, value) {
    if (!points) return 0;
    if (value <= points[0][0]) return Math.floor(points[0][1]);
    for (let i=1; i<points.length; i++) {
      const [end, to] = points[i];
      if (value < end) {
        const [start, from, hold] = points[i-1];
        return Math.floor(hold ? from : Math.fround(from+(to-from)*(value-start)/(end-start)));
      }
    }
    return Math.floor(points.at(-1)[1]);
  }
  function counts(name,index) {
    const plan = plans[name];
    return Object.fromEntries(kinds.map(kind => [kind, countAt(plan[kind], index)]));
  }
  function liveDate(s) {
    return s.day - 1 + Number(s.time >= 19/24);
  }
  function slowest(group) {
    let speed = 5;
    if (group.greed || group.tough) speed = 2;
    if (group.breeder || group.killer || group.floater) speed = Math.min(speed,1.2);
    return speed*pixelsPerUnit;
  }
  function regularGates(s) {
    return s.sites.filter(b=>b.kind==='portal' && (b.level>0 || b.collapsePending) && !b.outerSpawner);
  }
  function sourceFor(g,side,outer=false,checkOtherSide=true) {
    const s=g.state;
    if (outer) {
      const gate=s.sites.find(b=>b.outerSpawner && b.side===side);
      return gate || {id:'outer'+side, side, x:s.outerPortalX?.[side] ?? (side<0?20:s.width-20)};
    }
    const gates=regularGates(s);
    const nearest=dir => gates.filter(b=>b.side===dir)
      .sort((a,b)=>Math.abs(a.x-g.center)-Math.abs(b.x-g.center))[0];
    return nearest(side)||(checkOtherSide?nearest(-side):null);
  }
  function queue(g,gate,name,index) {
    if (!gate) return;
    const group=counts(name,index);
    const remaining=kinds.reduce((sum,k)=>sum+group[k],0);
    if (!remaining) return;
    const s=g.state;
    let wave=s.waves.find(w=>w.gate===gate.id && w.batches);
    if (!wave) {
      wave={gate:gate.id,x:gate.x,side:gate.side,timer:.15,count:0,total:0,batches:[]};
      s.waves.push(wave);
    }
    wave.batches.push({name,group,speedLimit:slowest(group)});
    wave.count+=remaining; wave.total+=remaining;
    // Portal.SpawnEnemies updates this flag on each nonempty call. A later
    // defense batch can therefore keep a portal open after a scheduled wave.
    wave.closeAfterSpawn=name!=='defense';
    gate.open=true;
  }
  function spawn(g,w,kind,speedLimit,name) {
    const enemy={
      id:g.id(),kind,x:w.x,home:w.x,side:w.side,dir:-w.side,hp:hp[kind],maxHp:hp[kind],
      y:kind==='floater'?39:0,action:'walk',cooldown:.15,loot:'',flee:false,
      speedLimit,retaliation:name==='collapse'||name==='final',carryingPerson:null
    };
    g.startRaiderMarch(enemy);
    g.state.enemies.push(enemy);
  }
  function emit(g,w) {
    // A single portal shares its random draw queue across simultaneous arrivals.
    let ticket=Math.floor(g.random()*w.count);
    for (const batch of w.batches) for (const kind of kinds) {
      if (ticket<batch.group[kind]) {
        batch.group[kind]--;
        w.count--;
        spawn(g,w,kind,batch.speedLimit,batch.name);
        return;
      }
      ticket-=batch.group[kind];
    }
  }
  function planTonight(g) {
    const s=g.state, name=s.day===s.bossDay?'blood':s.day===s.bossDay+1?'recovery':'regular';
    s.raidDay=s.day;
    s.raidSchedule=[];
    if (s.finalBattle) return;
    const directions=name==='regular' ? sides : [g.random()<.5?-1:1];
    if (name==='recovery')s.recoveryScheduledDay=s.day;
    const index=s.day-1;
    const speed=slowest(counts(name,index));
    // First preset: 02:00. Most other standard presets: 01:00. The first
    // preset can also reappear as one of the seventeen regular presets.
    g.chooseDayProfile();
    const arrival=(19+s.arrivalHour)*s.dayLength/24;
    for (const side of directions) {
      const gate=sourceFor(g,side);
      if (!gate) continue;
      const road=Math.abs(gate.x-g.ensureWallBorders().outer[gate.side]);
      const departure=arrival-road/speed;
      s.raidSchedule.push({side,name,index,departure,warning:departure-s.dayLength/4,opened:false});
    }
  }
  function dispatchEvents(g) {
    const s=g.state;
    if(s.intro?.clockStarted===false)return;
    if (s.raidDay!==s.day) {
      // An existing save may already have passed the night's old spawn event.
      if (!s.raidDay && s.time>=16.5/24) {s.raidDay=s.day;s.raidSchedule=[];}
      else planTonight(g);
    } else if (!s.finalBattle && s.day===s.bossDay+1 && s.recoveryScheduledDay!==s.day &&
      !s.raidSchedule?.length) {
      // Earlier editions saved this particular night with no appointments.
      planTonight(g);
    }
    if (s.finalBattle) {s.raidSchedule=[];return;}
    const now=s.time*s.dayLength;
    for (const event of s.raidSchedule || []) {
      if (event.opened && now<event.departure) continue;
      if (!event.opened && now>=event.warning) {
        const gate=sourceFor(g,event.side,false,false);
        if(gate)gate.open=true;
        event.opened=true;
      }
      if (now>=event.departure) {queue(g,sourceFor(g,event.side),event.name,event.index);event.done=true;}
    }
    s.raidSchedule=s.raidSchedule.filter(e=>!e.done);
  }
  function checkGuards(g,dt) {
    const s=g.state;
    for (const gate of regularGates(s)) {
      if (gate.hp<gate.maxHp && gate.lastGuardHp!==gate.hp) gate.open=true;
      gate.lastGuardHp=gate.hp;
      // A running guard coroutine checks for nearby citizens again after its
      // cooldown. HP prevents starting the outer scan, not finishing this loop.
      const guarding=gate.guardPhase==='active' || (gate.guardPhase==null && gate.guardTime!=null);
      if(gate.hp<=0 && !guarding)continue;
      if(gate.guardTime!=null){
        gate.guardTime-=dt;
        if(gate.guardTime>1e-9)continue;
      }
      const nearby=p=>Math.abs(p.x-gate.x)<=8*pixelsPerUnit;
      const threatened=nearby(s.player) || s.people.some(p=>!p.captured && citizenRoles.has(p.role) && nearby(p));
      if(!gate.open || !threatened){
        gate.guardPhase='scan';gate.guardTime=1;
      } else if(guarding){
        queue(g,gate,'defense',liveDate(s));
        gate.guardPhase='active';gate.guardTime=8;
      } else {
        gate.guardPhase='active';gate.guardTime=2+g.random()*6;
      }
    }
  }
  function finishPortalCollapses(g) {
    const s=g.state;
    for(const gate of regularGates(s)) {
      if(!gate.collapsePending)continue;
      const wave=s.waves.find(w=>w.gate===gate.id);
      // The portal deregisters one update after its last blueprint is taken.
      // That enemy can still be in the 0.15-second emergence animation.
      if(wave && (wave.count>1 || (wave.count===1 && wave.timer>.15))) {
        gate.lastBlueprintTaken=false;
        continue;
      }
      if(wave && !gate.lastBlueprintTaken){gate.lastBlueprintTaken=true;continue;}
      gate.collapsePending=false;
      gate.destroyedAt=s.elapsed;
      const remaining=regularGates(s).length;
      s.destroyed=4-remaining;
      g.recordEvent('portal');
      if(!remaining && !s.finalBattle){
        s.finalBattle=true;s.raidSchedule=[];
        for(const side of sides)g.queueClassicWave('final',liveDate(s),side);
        g.say('最后一座传送门已倒下。击退两翼的最后反扑！');
      }
    }
  }
  function attachClassicWaves(Game) {
    const proto=Game.prototype;
    if(proto.classicRaidCounts)return;
    proto.classicRaidCounts=counts;
    proto.raidIsAttacking=function() {
      return this.state.enemies.some(e=>e.hp>0 && !e.flee && !e.loot);
    };
    proto.becomeSafe=function() {
      const s=this.state;
      s.kingdomSafe=true;
      if(s.day>1 && this.camp.level) s.tax=[5,6,6,7,4,1][this.camp.level-1];
    };
    proto.sunriseRaid=function() {
      const s=this.state;
      s.kingdomSafe=false;
      if(!this.raidIsAttacking())this.becomeSafe();
      // Ground raiders subscribe to the day-start event, even after a portal
      // collapses. A charge already under way finishes before the raider turns.
      for(const e of s.enemies) {
        if(!['greed','tough','masked'].includes(e.kind))continue;
        e.retreatAtDawn=true;
        if(!e.charging)e.flee=true;
      }
    };
    proto.checkRaidOutcome=function(wasAttacking) {
      const s=this.state;
      if(s.status!=='playing' || this.raidIsAttacking())return;
      // AttackDone is delivered as soon as a retreat starts. A living raider
      // walking home still appears on screen after a skirmish has been won.
      if(s.finalBattle && wasAttacking) {
        s.status='won';this.recordEvent('victory');
        this.say('四座传送门已倒下，最后的反扑也已击退。王国得以安宁。');
      }
      if(wasAttacking && s.time>=0 && s.time<16.5/24 && !s.kingdomSafe)this.becomeSafe();
    };
    // Methods also exposed for scenario tests and replay tools.
    proto.queueClassicWave=function(name,index,side) {queue(this,sourceFor(this,side,name==='final'),name,index);};
    proto.becomeUnsafe=function() {
      const s=this.state;
      s.kingdomSafe=false;
      this.staffTowers(true);
      const free=s.people.filter(p=>p.role==='archer' && !p.captured && !p.station && !p.knightId && p.party==null)
        .sort((a,b)=>a.x-b.x);
      const leftCount=Math.floor(free.length/2);
      for(const [i,p] of free.entries())p.side=i<leftCount?-1:1;
    };
    proto.nightfall=function() {
      this.becomeUnsafe();
      if(this.state.finalBattle)return;
      this.say(this.state.day===this.state.bossDay?'血月将至，敌军正赶向边境。':
        this.state.day===this.state.bossDay+1?'血月已过，今晚可以休整。':'夜幕降临，守住皇冠。');
    };
    proto.destroyPortal=function(gate) {
      if(!gate.level || gate.outerSpawner)return;
      const s=this.state, previous=4-regularGates(s).length;
      this.rememberFallingGate(gate);
      gate.hp=0;gate.level=0;gate.collapsePending=true;
      this.becomeUnsafe();
      queue(this,gate,'collapse',previous);
      this.say('传送门即将崩塌。留意门口集结的敌军。');
    };
    proto.waveTick=function(dt) {
      const s=this.state;
      const old=s.waves.filter(w=>!w.batches), current=s.waves.filter(w=>w.batches);
      // Legacy in-flight waves retain the roster and timer stored in the save.
      if (old.length) {s.waves=old;this.advanceLegacyWave(dt);s.waves.push(...current);}
      // SpawnEnemy starts its 0.15-second wait in the dispatch frame.
      // Only queues that already existed have accrued this frame's elapsed time.
      if(s.status==='playing')dispatchEvents(this);
      checkGuards(this,dt);
      finishPortalCollapses(this);
      for(const w of current) {
        w.timer-=dt;
        if(w.timer>0)continue;
        emit(this,w);
        w.timer+=.2+.2*this.random();
        if(!w.count) {
          const gate=s.sites.find(b=>b.id===w.gate);
          if(gate){
            if(w.closeAfterSpawn ?? (w.batches.at(-1).name!=='defense'))gate.open=false;
          }
        }
      }
      s.waves=s.waves.filter(w=>w.count>0);
    };
  }
  globalThis.attachClassicWaves=attachClassicWaves;
  if (typeof module!=='undefined' && module.exports) module.exports=attachClassicWaves;
})();
