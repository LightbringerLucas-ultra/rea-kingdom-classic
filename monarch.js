// Fixed-step input, mounted travel and local achievements. Distances are pixels.
(() => {
  'use strict';
  const U=40;
  const limit = (x, low, high) => Math.max(low, Math.min(x, high));
  const mountStep=.02,mountAcceleration=.35;
  // Measured horizontal contact impulse on the flat road at each physics step.
  const mountFriction=.18973666;
  if(typeof module!=='undefined' && module.exports)require('./assets/price-layout.js');
  const priceKey={forest:'Tree',bow:'ShopBow',hammer:'ShopHammer',scythe:'ShopScythe',shield:'ShopShield',
    archerStatue:'Statue Archer',builderStatue:'Statue Worker',stoneShrine:'Mason Shrine Wood',standard:'Border',merchant:'Merchant'};
  const raisedPrices=new Set(['bow','hammer','scythe','merchant','steed','archerStatue','builderStatue']);
  // A price slot is one hundredth of a Unity unit in front of its payable.
  function priceDepth(state,site,kind) {
    const z=site.classicTreeAppearance?.z??site.z??({
      bow:1.5,hammer:1.5,scythe:1.5,shield:2.3,catapult:2.2,camp:.4,
      wall:.1,tower:1.6,steed:1,archerStatue:2,builderStatue:2,teleporter:1.1,
      portal:1.1,stoneShrine:1.7,merchant:.75879,standard:.15,
      farm:site.level||site.x===state.campX+26*U?-.01:-.02
    })[kind];
    return z==null?null:z-.01;
  }
  function tenderSlot(state,site,cost,index) {
    const kind=site.kind||site.role,prefix={camp:'Castle',farm:'Farmhouse',tower:'Tower',wall:'Wall'}[kind];
    const key=prefix ? prefix+(site.wreckLevel||site.level)+(site.wreckLevel?' Wreck':'')
      : kind==='catapult' ? (site.side<0?'Left':'Right')
      : kind==='teleporter' ? (site.level?'Teleporter':'TeleporterRift') : priceKey[kind];
    const [ox,oy,spacing]=kind==='steed' ? [0,1.5,.4] : globalThis.classicPriceLayout?.[key]||[0,2.5,.4];
    const lower=cost<7?cost:Math.floor(cost/2),upper=index>=lower;
    const halfWidth=((upper?cost-lower:lower)-1)*.5;
    const dx=((upper?index-lower:index)-halfWidth)*spacing;
    const base=kind==='catapult'?state.campX-11.5*U:site.x;
    return {x:base+(ox+dx)*U,y:(oy+(raisedPrices.has(kind)?0:-.875)+(upper?.4:0)+.3*(Math.cos(dx)-1))*U,z:priceDepth(state,site,kind)};
  }
  function tenderCoinPosition(flight,destination,elapsed,depth=flight?.depthDelta||0) {
    if(!flight)return destination;
    const x=flight.endX??destination.x,y=flight.endY??destination.y;
    const duration=Math.hypot(x-flight.x,y-flight.y,depth)/(5*U);
    const u=duration ? limit((elapsed-flight.at)/duration,0,1) : 1;
    const progress=limit((3-2*u)*u*u+3.063589*u*(1-u)**2,0,1);
    return {x:flight.x+(x-flight.x)*progress,y:flight.y+(y-flight.y)*progress};
  }
  globalThis.classicTenderSlot=tenderSlot;
  globalThis.classicTenderCoinPosition=tenderCoinPosition;
  function mountSpeed(p,surface) {
    const speed=p.running ? (p.steed==='fast' ? 3.9 : 3.6) : 2;
    return p.moving ? speed*p.dir*(surface==='forest' ? .85 : 1) : 0;
  }
  function advanceMount(game,p,dt,initialSurface) {
    const s=game.state;
    if (!p.rideMotion) {
      // Older saves store gait and facing but have no rigidbody history.
      const target=mountSpeed(p,initialSurface);
      p.rideMotion={target,velocity:Math.sign(target)*Math.max(0,Math.abs(target)-mountFriction),phase:0};
    }
    const m=p.rideMotion;
    m.phase+=dt;
    while (m.phase+1e-9>=mountStep) {
      m.phase=Math.max(0,m.phase-mountStep);
      if (m.target>0 && m.velocity<m.target) m.velocity=Math.min(m.target,m.velocity+mountAcceleration);
      if (m.target<0 && m.velocity>m.target) m.velocity=Math.max(m.target,m.velocity-mountAcceleration);
      m.velocity=Math.sign(m.velocity)*Math.max(0,Math.abs(m.velocity)-mountFriction);
      const next=p.x+m.velocity*mountStep*U;
      p.x=limit(next,s.westLimit??20,s.eastLimit??s.width-20);
      if (p.x!==next)m.velocity=0;
      // A drop policy changes after Update. A later physics contact credits the rider.
      if(s.coins.length)game.collectUnlockedDrops(game.previousFrameClock??s.frameClock??s.elapsed);
    }
  }
  const purseUpdate=typeof module!=='undefined' && module.exports ? require('./purse.js') : globalThis.updateClassicPurse;
  function attachClassicMonarch(Game) {
    const proto = Game.prototype;
    // A native menu save persists the visible price coins as world objects.
    // The player's interrupted payment and each coin's flight are not resumed.
    function restorePriceCoins(game){
      const s=game.state;
      const pending=s.tender;
      for(const tx of [pending,s.priceFade]){
        if(!tx)continue;
        const site=s.sites.find(b=>b.id===tx.id)||s.people.find(p=>p.id===tx.id);
        if(pending===tx){
          if(site)site.paid=tx.original||0;
          s.tender=null;
        } else if(tx.fadeElapsed>=Math.fround(.2)){
          for(const flight of tx.flights||[])game.recycleCoinSlot(flight);
          continue;
        }
        for(let i=0;i<tx.reserved;i++){
          const index=(tx.original||0)+i,flight=tx.flights?.[index];
          const slot=tenderSlot(s,site||{kind:tx.kind,x:tx.x},tx.cost,index);
          const depth=flight?.depthDelta??(slot.z==null?0:(slot.z-(s.player.z??1.005))*U);
          const at=tenderCoinPosition(flight,slot,s.elapsed,depth);
          game.coin(at.x,0,0,false,at.y,0,flight?.poolSlot);
        }
      }
      delete s.priceFade;
    }
    Game.loadMenuSave=function(raw){
      const game=Game.load(raw,true);
      if(game.state.harvests?.length)game.state.harvests=[];
      for(const coin of game.state.coins){
        if(coin.harvest==null || !(coin.vx || coin.vy || coin.lock>0 || coin.age<(coin.nobodyUntil||0)))continue;
        coin.vx=0;coin.vy=0;coin.lock=0;coin.initialLock=0;
        coin.nobodyUntil=0;coin.fieldRemainder=0;
      }
      restorePriceCoins(game);
      if(Array.isArray(game.state.menuChargingKnights))game.resumeMenuCharges();
      game.restartTrollChasesAfterMenuLoad();
      game.restartFaunaAfterMenuLoad();
      return game;
    };
    proto.saveForMenu=function(){
      const raw=this.save(true),s=this.state;
      if(!s.tender && !s.priceFade && !this.recentGateCharges && !s.harvests?.length)return raw;
      const stored=Game.load(raw);
      if(stored.state.harvests?.length)stored.state.harvests=[];
      restorePriceCoins(stored);
      if(this.recentGateCharges)stored.state.menuChargingKnights=Array.from(this.recentGateCharges.keys());
      return stored.save(true);
    };
    const widths={camp:2,bow:2.62,hammer:2.64,scythe:2.64,shield:1,farm:3,catapult:1,
      forest:.97,portal:2,teleporter:2.4,steed:2,standard:1.5,stoneShrine:2,
      archerStatue:2.22,builderStatue:2.22,merchant:1};
    proto.inPaymentRange=function(target,x,padding=0){
      const kind=target.kind||target.role;
      let width=widths[kind],offset=0;
      if(kind==='wall'){
        const level=target.wreckLevel||target.level;
        width=level===0?1.5:target.wreckLevel?(level===1?.78:.76):(level===1?.6:.7);
        if(level===1)offset=target.wreckLevel?.18:.14;
      }
      if(kind==='tower')width=target.level>=2?.86:1.5;
      if(kind==='teleporter' && !target.level)width=2;
      if(kind==='standard')offset=.25;
      if(kind==='farmField' && padding>0)width=2.2;
      return Number.isFinite(width) && Math.abs(x-target.x-offset*40)<=width*20+padding+1e-6;
    };
    // Phase order is dawn, day, dusk, night. Several regular presets share weather.
    const firstWeather = ['mist','clear','clear','clear'];
    const regularWeather = [
      ['clear','clear','clear','clear'], ['fog','fog','cloud','fog'], ['fog','fog','fog','fog'],
      ['clear','clear','wind','fog'], ['cloud','fog','clear','clear'], ['clear','clear','clear','rain'],
      ['cloud','cloud','rain','rain'], ['clear','clear','clear','clear'], ['rain','cloud','cloud','fog'],
      ['clear','clear','clear','clear'], ['clear','clear','clear','cloud'], ['clear','clear','clear','clear'],
      ['mist','cloud','wind','clear'], ['cloud','cloud','cloud','cloud'], ['clear','clear','cloud','cloud'],
      firstWeather, ['fog','fog','fog','fog']
    ];
    proto.chooseDayProfile = function() {
      const s=this.state;
      if(s.weatherDay===s.day) return;
      s.weatherDay=s.day;
      if(s.dayArt!=null)s.previousDayArt=s.dayArt;
      if(s.day===1){s.weatherProfile=firstWeather;s.dayArt=3748;}
      else if(s.day===s.bossDay) {
        const wet=['rain','rain','rain','rain'];
        const choices=[wet,['rain','storm','storm','storm'],wet,['autumn','autumn','autumn','autumn']];
        const pick=Math.floor(this.random()*choices.length);
        s.weatherProfile=choices[pick];s.dayArt=[3729,3733,3738,3745][pick];
      } else if(s.day===s.bossDay+1){
        s.weatherProfile=['clear','clear','clear','clear'];s.dayArt=[3746,3739,3740,3742][s.rng%4];
      } else {
        const pick=Math.floor(this.random()*regularWeather.length);
        s.weatherProfile=regularWeather[pick];
        s.dayArt=[3727,3734,3736,3749,3751,3732,3743,3737,3735,3731,3747,3726,3741,3730,3750,3748,3728][pick];
      }
      s.arrivalHour=s.weatherProfile===firstWeather?2:1;
    };
    proto.ride = function (dt, input) {
      const s = this.state, p = s.player;
      const dir = Math.sign(input.move || 0);
      advanceMount(this,p,dt,p.rideMotion ? null : this.groundAt?.(p.x+p.dir*20));
      const surface = this.groundAt?.(p.x+p.dir*20) ?? 'grass';
      const fast = p.steed === 'fast';
      p.wellFed ??= 0;
      p.fatigue ??= 0;
      p.idleGrass ??= 0;
      const rearExpired=(p.rearClock||0)+1e-8<dt;
      p.rearClock = Math.max(0, (p.rearClock || 0) - dt);
      p.rearLock = Math.max(0, (p.rearLock || 0) - dt);
      const pressed=!!input.run && !p.runPressed, released=!input.run && p.runPressed;
      p.runPressed=!!input.run;
      let gait=p.gait ?? (p.running?'run':p.grazing?'eat':p.moving?'walk':'stand');
      const previous=gait;
      const startRun=()=>{
        if (!p.fatigue) {
          gait='run';this.noteTutorial('gallop');
          if (!p.hasGalloped) {p.hasGalloped=true;this.recordEvent('firstGallop');}
        } else if (!p.rearLock) {gait='rear';p.rearClock=.8;p.rearLock=2.5;}
      };
      if (gait==='stand') {
        p.stamina+=15*dt;
        if (surface==='grass' && p.wellFed<36 && p.idleGrass>.5) gait='eat';
        if (dir) {if(pressed) startRun();else gait='walk';}
      } else if (gait==='eat') {
        if (p.idleGrass>1.5) {p.stamina=100;p.wellFed=48;p.fatigue=0;gait='stand';}
        if (dir) gait='walk';
      } else if (gait==='rear') {
        if (rearExpired) gait='stand';
      } else {
        if (gait==='walk') p.stamina+=5*dt;
        else if (!p.wellFed) p.stamina-=(fast?5:8)*dt;
        if (!dir || dir!==p.dir) gait='stand';
        else if (gait==='walk' && pressed) startRun();
        else if (gait==='run' && released) gait='walk';
        else if (gait==='run' && p.stamina<=0) {
          if (this.random()<.7) p.stamina=25;
          else {gait='walk';p.fatigue=fast?30:20;}
        }
      }
      if (gait!==previous && (gait==='stand' || gait==='eat')) p.idleGrass=0;
      // Input checks the time from the preceding frame. Unity then advances
      // these single-precision timers, including the first frame of a new gait.
      const frameTime=Math.fround(dt);
      p.idleGrass=Math.fround(p.idleGrass+frameTime);
      p.wellFed=Math.max(0,Math.fround(p.wellFed-frameTime));
      p.fatigue=Math.max(0,Math.fround(p.fatigue-frameTime));
      p.gait=gait;p.grazing=gait==='eat';p.running=gait==='run';p.moving=p.running || gait==='walk';
      if (p.moving)p.dir=dir;
      p.rideMotion.target=mountSpeed(p,surface);
      const barrier=s.intro?.barrierX;
      if(!s.tutorialDone && Number.isFinite(barrier) && p.x<barrier+.87*40 && dir<0){
        p.x=barrier+.87*40;
        p.rideMotion.velocity=0;p.rideMotion.target=0;
        if(!p.rearLock){p.rearClock=.8;p.rearLock=2.5;p.gait='rear';p.running=p.moving=false;}
      }
      p.exhausted = p.fatigue > 0;
      p.puff=(p.moving || p.gait==='stand') && (p.exhausted || p.stamina<=20);
      p.stamina = limit(p.stamina,0,100);
    };

    proto.dropFromPurse = function () {
      const p = this.state.player;
      if (!p.coins || (this.state.tutorial && !this.state.tutorialDone && !this.state.tutorial.done.includes('fire'))) return;
      p.coins--; this.tossWalletCoin();
    };
    proto.tossWalletCoin=function() {
      const s=this.state,p=s.player;
      const c=this.coin(p.x+p.dir*.125*U,(this.random()-.5)*U,5,true,.79*U,2.5*U);
      c.dropperUnlockAt=(s.frameClock??s.elapsed+(s.accumulator||0))+c.lock;
      return c;
    };
    proto.updatePurse=function(dt) {
      purseUpdate(this,dt);
    };
    proto.cancelTender = function () {
      const s=this.state, tx=s.tender;
      if (!tx) return;
      if(tx.phase==='cancelling')return;
      if(tx.phase==='holding'){s.tender=null;return;}
      tx.phase='cancelling';tx.wait=0;
    };
    proto.updateTender = function(dt,input) {
      const s=this.state, p=s.player, down=!!input.pay, pressed=down&&!s.payLatch;
      s.payLatch=down;
      if(s.priceFade && dt>0){
        const fade=s.priceFade;
        if(fade.retiring){
          for(const flight of fade.flights||[])this.recycleCoinSlot(flight);
          delete s.priceFade;
        }else if(fade.fadeElapsed>=Math.fround(.2)){
          fade.retiring=true;
        }else fade.fadeElapsed=Math.fround(fade.fadeElapsed+Math.fround(dt));
      }
      if (s.travel) { this.updateTravel(dt,input,pressed); return; }
      if (!down && !s.tender) return;
      let tx=s.tender;
      let o;
      if (tx) {
        tx.phase??=tx.complete?'complete':tx.reserved || tx.age>=.15?'paying':'holding';
        const site=s.sites.find(v=>v.id===tx.id);
        const actor=site?null:s.people.find(v=>v.id===tx.id);
        const target=site||actor;
        if (tx.phase==='cancelling') {
          tx.wait=Math.fround(tx.wait+Math.fround(dt));
          if(tx.wait<=Math.fround(.3))return;
          if(target)target.paid=tx.original;
          for(let i=0;i<tx.reserved;i++){
            const index=tx.original+i,flight=tx.flights?.[index];
            const destination=tenderSlot(s,target||{kind:tx.kind,x:tx.x},tx.cost,index);
            const at=tenderCoinPosition(flight,destination,s.elapsed);
            const c=this.coin(at.x,0,0,false,at.y,0,flight?.poolSlot);
            c.friendlyClaimedByRider=true;c.fieldRemainder=-dt;
          }
          s.tender=null;return;
        }
        if(site) {
          const offer=this.tutorialOffer(site) && this.offer(site);
          if(offer) o={entity:site,x:site.x,kind:site.kind,...offer};
        } else if(actor && tx.kind==='trade' && actor.role==='merchant' && !actor.delivery && !actor.returning) {
          o={entity:actor,x:actor.x,kind:tx.kind,cost:tx.cost};
        }
        if (!o || o.disabled || tx.kind!==o.kind || tx.cost!==o.cost ||
            (!tx.complete && (p.running || !this.inPaymentRange(o.entity,p.x)))) {
          this.cancelTender();if(s.tender)s.tender.wait=Math.fround(dt);return;
        }
        tx.x=o.x;
        if (tx.complete) {
          tx.wait=Math.fround(tx.wait+Math.fround(dt));
          if (tx.wait>Math.fround(.3)) {
            tx.fadeElapsed=Math.fround(dt);
            s.priceFade=tx;
            // The model's payable finalizes the last slot; its coin was reserved below.
            o.entity.paid=tx.cost-1; s.tender=null; this.pay(o,true);
          }
          return;
        }
        if(tx.phase==='holding'){
          if(!down){this.dropFromPurse();this.cancelTender();return;}
          tx.age=Math.fround(tx.age+Math.fround(dt));
          if(tx.age>Math.fround(.15)){tx.phase='paying';tx.wait=0;}
          return;
        }
        if (!down) {
          this.cancelTender();
          // Native UpdatePayState completes the current transaction frame even
          // when release changes the next frame's state to Cancelling.
        }
      } else {
        if (!pressed) return;
        o=p.running ? null : this.interaction();
        if (!o || o.disabled) { this.dropFromPurse(); return; }
        if (!o.cost) { this.pay(o); return; }
        if (!p.coins) return;
        s.tender={id:o.entity.id,kind:o.kind,cost:o.cost,original:o.paid||0,reserved:0,
          x:o.x,age:0,wait:0,complete:false,phase:'holding'};
        return;
      }
      tx.wait=Math.fround(tx.wait+Math.fround(dt));
      if (tx.reserved && tx.wait<=Math.fround(.3)) return;
      if (!p.coins) { this.cancelTender(); return; }
      // Wallet.MoveCoin captures the rider's wallet position when each coin leaves.
      const slot=tenderSlot(s,o.entity,tx.cost,tx.original+tx.reserved);
      (tx.flights??=[])[tx.original+tx.reserved]={poolSlot:this.borrowCoinSlot(),x:p.x+p.dir*.125*U,y:.79*U,at:s.elapsed,endX:slot.x,endY:slot.y};
      if(slot.z!=null)tx.flights[tx.original+tx.reserved].depthDelta=(slot.z-(p.z??1.005))*U;
      p.coins--; tx.reserved++; tx.wait=0;
      if (tx.reserved+tx.original===tx.cost) {tx.phase='complete';tx.complete=true;}
      o.entity.paid=Math.min(tx.cost-1,tx.original+tx.reserved);
    };

    proto.recordEvent = function(kind, amount=1) {
      const s=this.state;
      const stats=s.history ??= {deer:0, kills:0, land:0, dropped:false, archers:0, earned:[]};
      const daysSurvived=s.day-1;
      // Flags in this build notify their achievements only on the first transition.
      if (['campfire','freeWall','overflow','firstGallop'].includes(kind)) {
        const flags=stats.flags??={};
        if (flags[kind]) return;
        flags[kind]=true;
      }
      const grant=title=>{
        if (!stats.earned.includes(title)) {
          stats.earned.push(title); s.lastAchievement=title; s.achievementUntil=s.elapsed+5;
        }
      };
      switch(kind) {
        case 'day':
          if (daysSurvived>0 && daysSurvived%5===0 && daysSurvived<=100) grant('生存 '+daysSurvived+' 天');
          if (daysSurvived===5 && !stats.kills) grant('五日未杀敌');
          if (daysSurvived===7 && !stats.dropped) grant('第八日仍未抛币');
          break;
        case 'victory': for (const days of [25,30,35,40]) if(daysSurvived<days) grant(days+' 日内守住王冠'); break;
        case 'firstGallop': if(s.day>=9) grant('第九日后首次疾驰'); break;
        case 'playerCoinHitGround': stats.dropped=true; break;
        case 'enemyKilled': stats.kills++; break;
        case 'deerKilled': if(++stats.deer===10 && s.day===4) grant('第四日猎鹿宴'); break;
        case 'archer':
          // Existing saves can establish a lower bound from their living archers.
          stats.archers??=Math.max(0,s.people.filter(v=>v.role==='archer').length-1);
          if(++stats.archers===8 && s.day===1) grant('首日八名弓手');
          break;
        case 'campfire': if(s.day===3) grant('第三日点火'); break;
        case 'freeWall': if(s.day===2) grant('第二日的馈赠'); break;
        case 'overflow': if(s.day<=6) grant('第六日前钱袋满溢'); break;
        case 'forestSpan': stats.land=amount; if(s.day<=7 && stats.land>=120) grant('第七日前开垦荒林'); break;
        case 'portal': if(s.day<=10) grant('十日内反击'); break;
      }
    };
  }
  globalThis.attachClassicMonarch=attachClassicMonarch;
  if(typeof module!=='undefined' && module.exports) module.exports=attachClassicMonarch;
})();
