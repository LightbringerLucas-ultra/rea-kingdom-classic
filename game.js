/* Local learning edition. All rules below are an independent simulation.
   Distances are world pixels; clocks and work amounts are in simulated seconds. */
(() => {
  'use strict';
  const MAP_WIDTH = 400 * 40, TICK = 1 / 30, WORLD_UNIT = 40;
  const crownPhysics=typeof module!=='undefined' && module.exports?require('./crown.js'):globalThis.classicCrown;
  const fieldCoins=typeof module!=='undefined' && module.exports?require('./world-coins.js'):globalThis.classicFieldCoins;
  const siegeDebris=typeof module!=='undefined' && module.exports?require('./wreckage.js'):globalThis.classicSiegeWreckage;
  const box=typeof module!=='undefined' && module.exports?require('./vendor/planck.js'):globalThis.planck;
  const cursorWorlds=new WeakMap();
  function cursorBody(s,travel){
    if(cursorWorlds.has(travel))return cursorWorlds.get(travel);
    const origin=travel.cursorX,unit=WORLD_UNIT,v=box.Vec2;
    // Player Wall centres are on the 1/32-unit scene grid. The rider limits
    // also exist in older saves where they were recorded to two decimal places.
    const wallX=limit=>Math.round(limit/unit*32)/32-origin/unit;
    const west=wallX(s.westLimit??20),east=wallX(s.eastLimit??s.width-20);
    const world=new box.World(v(0,-15));
    world.setContinuousPhysics(false);
    world.createBody({position:v((west+east)/2,.43)}).createFixture(box.Box((east-west)/2+2,.4375),{friction:.4});
    for(const x of [west,east])world.createBody({position:v(x,3)}).createFixture(box.Box(.5,3),{friction:.4});
    const body=world.createDynamicBody({position:v(0,.875),linearVelocity:v(travel.speed/unit,0),angularDamping:.05});
    body.createFixture(box.Box(1,1,v(0,1)),{density:.25,friction:.4});
    const simulation={world,body,origin};
    cursorWorlds.set(travel,simulation);
    return simulation;
  }
  const towerPosts=typeof module!=='undefined' && module.exports?require('./tower-posts.js'):globalThis.classicTowerPosts;
  const SIDE = [-1, 1];
  const residentCoinCapacity={builder:3,citizen:3,archer:12,farmer:15};
  function persistentState(state) {
    // A dead portal opts out of the native save before its retaliation drains.
    // Its permanent rift exists only after the uninterrupted collapse finishes.
    const deadPortals=new Set(state.sites.filter(site=>site.kind==='portal' && !site.outerSpawner &&
      site.hp===0 && !site.level).map(site=>site.id));
    const sites=state.sites.filter(site=>!(site.kind==='teleporter' && site.expires) &&
      !(site.collapsePending && deadPortals.has(site.id)));
    const data={...state,travel:null,sites};
    if(deadPortals.size){
      data.waves=state.waves.filter(wave=>!deadPortals.has(wave.gate));
    }
    if(state.sites.some(site=>site.collapsePending && deadPortals.has(site.id))){
      data.destroyed=4-sites.filter(site=>site.kind==='portal' && !site.outerSpawner && (site.level>0 || site.collapsePending)).length;
    }
    return data;
  }
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  const seedOf = input => Array.from(String(input)).reduce((n, c) =>
    Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) || 1;
  // Appearance has its own random stream so redrawing or loading an old save
  // cannot advance portal, population or weather randomness.
  function appearance(s,p,royal=false) {
    let value=seedOf(s.seed+'|appearance|'+(royal?'rider':p.id));
    const random=()=>{
      value=(value+0x6d2b79f5)>>>0;
      let n=Math.imul(value^(value>>>15),value|1);
      n^=n+Math.imul(n^(n>>>7),n|61);
      return ((n^(n>>>14))>>>0)/4294967296;
    };
    const hex=(h,s,v)=>{
      const component=n=>{
        const k=(n+h*6)%6;
        return Math.round(255*v*(1-s*Math.max(0,Math.min(k,4-k,1)))).toString(16).padStart(2,'0');
      };
      return '#'+component(5)+component(3)+component(1);
    };
    if(royal){const g=random()<.5?'king':'queen';p.gender??=g;}
    const v=random();
    p.skinColor??=hex(v/18,.19+v/5,.97-.65*v);
    if(royal){
      const bright=random()<.5;
      p.outfitColor??=hex(random(),bright?.6:.7,bright?.8:.6);
    }else{
      p.outfitColor??=hex(random(),.25,.4+.1*random());
      p.beggarColor??=hex(.08+.04*random(),.24,.15+.1*random());
    }
  }
  const nearest = (items, x, test = () => true) => {
    let best = null, distance = Infinity;
    for (const item of items) {
      const d = Math.abs(item.x - x);
      if (d < distance && test(item)) { distance = d; best = item; }
    }
    return best;
  };
  const followsKnight=(p,leader)=>p.role==='archer' && !p.captured && p.knightRoster!==false && p.knightId===leader.id;
  function walk(unit, target, speed, dt) {
    const dx = target - unit.x;
    if (Math.abs(dx) > 1) unit.dir = Math.sign(dx);
    unit.x += clamp(dx, -speed * dt, speed * dt);
    return Math.abs(target - unit.x);
  }
  // Workers stay in rows even when jobs are scarce. Native dummy columns cost
  // zero. Row-first scans also decide which particular worker takes a tied job.
  function matchWork(workers,jobs,cost) {
    const columns=Math.max(workers,jobs);
    const matrix=Array.from({length:workers},(_,r)=>{
      const row=Array.from({length:columns},(_,c)=>c<jobs?cost(r,c):0);
      const min=Math.min(...row);
      return row.map(value=>value-min);
    });
    const taken=Array(columns).fill(-1), choice=Array(workers).fill(-1);
    const marked=Array(workers).fill(-1), covered=Array(workers).fill(false);
    let count=0;
    for(let r=0;r<workers;r++){
      const c=matrix[r].findIndex((value,i)=>value===0 && taken[i]===-1);
      if(c!==-1){choice[r]=c;taken[c]=r;count++;}
    }
    while(count<workers){
      const closed=taken.map(r=>r!==-1);
      marked.fill(-1);covered.fill(false);
      for(;;){
        let row=-1,col=-1,min=Infinity;
        for(let r=0;r<workers && row===-1;r++){
          if(covered[r])continue;
          for(let c=0;c<columns;c++){
            if(closed[c])continue;
            const value=matrix[r][c];
            if(value===0){row=r;col=c;break;}
            min=Math.min(min,value);
          }
        }
        if(row===-1){
          for(let r=0;r<workers;r++)for(let c=0;c<columns;c++){
            if(covered[r] && closed[c])matrix[r][c]+=min;
            if(!covered[r] && !closed[c])matrix[r][c]-=min;
          }
          continue;
        }
        marked[row]=col;
        if(choice[row]!==-1){
          covered[row]=true;closed[choice[row]]=false;
          continue;
        }
        // Follow alternating unassigned and assigned edges to a free column.
        while(row!==-1){
          col=marked[row];
          const previous=taken[col];
          taken[col]=row;choice[row]=col;row=previous;
        }
        count++;break;
      }
    }
    return choice;
  }
  // Mono enumerates these two registries in slot order. When a wall finishes
  // or a worker loses a hammer, the next registration reuses the latest hole.
  function registeredOrder(state,key,members) {
    const registry=state[key]??={ids:[],holes:[]};
    const {ids,holes}=registry;
    if(ids.length===members.length && members.every((item,i)=>item.id===ids[i]))return members;
    const pending=new Map(members.map(item=>[item.id,item]));
    const ordered=Array(ids.length);
    for(let i=0;i<ids.length;i++){
      if(ids[i]==null)continue;
      if(pending.has(ids[i])){
        ordered[i]=pending.get(ids[i]);pending.delete(ids[i]);
      }else{
        ids[i]=null;holes.push(i);
      }
    }
    for(const item of pending.values()){
      const i=holes.length?holes.pop():ids.length;
      ids[i]=item.id;ordered[i]=item;
    }
    return ordered.filter(Boolean);
  }
  // Costs are per upgrade and can be paid a coin at a time.
  const BUILDINGS = {
    camp: { name: '营地', costs: [1, 3, 6, 7, 8, 9] },
    wall: { name: '城墙', costs: [1, 3, 6, 9] },
    farm: { name: '农场', costs: [6, 9] },
    tower: { name: '箭塔', costs: [3, 5, 7, 9] },
    catapult: { name: '投石车', costs: [6] }
  };
  const TOOLS = {
    hammer: { name: '工锤', role: 'builder', cost: 3, rackX:-1.05, triggerX:.07, reach:.28 },
    bow: { name: '猎弓', role: 'archer', cost: 2, rackX:.4, triggerX:.03, reach:.21 },
    scythe: { name: '镰刀', role: 'farmer', cost: 5, rackX:-1.12, triggerX:-.04275, reach:.3542 },
    shield: { name: '骑士盾', role: 'knight', cost: 6, rackX:0, triggerX:0, reach:.34 }
  };
  const HP = [0, 25, 50, 200, 300];
  function stockSlots(s,rack) {
    const slots=rack.toolSlots??=[];
    let count=slots.filter(Boolean).length;
    // Old saves store only the count. Each purchase uses the first empty hanger.
    while(count<rack.stock){
      const empty=slots.indexOf(null);
      slots[empty<0?slots.length:empty]={serial:s.toolSerial=(s.toolSerial||0)+1};
      count++;
    }
    while(count>rack.stock){if(slots.pop())count--;}
    return slots;
  }
  function stockOne(s,rack) {
    rack.stock++;
    stockSlots(s,rack);
  }
  function residentTools(s) {
    const items=[];
    for(const rack of [...s.sites,...s.tools]){
      if(!TOOLS[rack.kind] || !rack.stock)continue;
      stockSlots(s,rack).forEach((item,slot)=>{
        if(!item)return;
        const offset=rack.maxLevel!==undefined && rack.kind!=='shield'?TOOLS[rack.kind].rackX+slot*.2:0;
        items.push({rack,slot,item,x:rack.x+offset*WORLD_UNIT});
      });
    }
    return items;
  }
  class ClassicGame {
    constructor(seed = Date.now(), landmarks = null, returning = false) {
      this.state = {
        version: 1, seed: String(seed), rng: seedOf(seed), nextId: 1, width: MAP_WIDTH,
        elapsed: 0, day: 1, time: -1/24, dayLength: 240, phase: 'dawn', status: 'playing',
        player: { x: MAP_WIDTH / 2, dir: 1, coins: 0, stamina: 100, maxStamina: 100, steed: 'regular',
          running: false, crowned: true, moving: false, grace: 0, exhausted: false },
        sites: [], people: [], enemies: [], animals: [], coins: [], shots: [], tools: [],
        crown: null, work: [], waves: [], parties: [], stone: false,
        blessing: { archerStatue: 0, builderStatue: 0 }, travel:null,
        destroyed: 0, finalBattle: false, message: '', messageTime: 0,
        aiClock: 0, payLatch: false, accumulator: 0, tax: 0
      };
      appearance(this.state,this.state.player,true);
      const scene=this.makeWorld(landmarks);
      const from=Math.fround(scene.left+2);
      for(let i=0;i<10;i++){
        const x=scene.random.range(from,-8);
        this.coin(scene.origin+x*WORLD_UNIT,0,0,false,.125*WORLD_UNIT,0);
        this.state.coins.at(-1).opening=true;
      }
      scene.startGrass();
      this.state.bossDay = 5 + Math.floor(this.random() * 2);
      this.beginTutorial(returning,scene.deer);
    }
    random() {
      const s = this.state;
      s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
      return s.rng / 4294967296;
    }
    impactRandom() {
      const s=this.state;
      s.impactRng=(Math.imul(s.impactRng??seedOf(s.seed+'|impact'),1664525)+1013904223)>>>0;
      return s.impactRng/4294967296;
    }
    id() { return this.state.nextId++; }
    say(message) { this.state.message = message; this.state.messageTime = 5; }
    site(kind, x, level = 0, side = Math.sign(x - this.center)) {
      const b = { id: this.id(), kind, x, side, level, maxLevel: BUILDINGS[kind]?.costs.length ?? 1,
        hp: 0, maxHp: 0, build: 0, totalWork: 0, paid: 0, stock: 0, cooldown: 0, unitX: x };
      this.state.sites.push(b);
      if(level && ['wall','farm','bow','hammer','scythe'].includes(kind))this.clearGrassFootprints(b);
      return b;
    }
    person(role, x, side = x < this.center ? -1 : 1) {
      const p = { id: this.id(), role, x, home: x, side, dir: side, action: 'idle', goal: x,
        held: 0, timer: this.random() * 2, invulnerable: 0, party: null, task: null,
        station: null };
      if(role==='vagrant')p.bornAt=this.state.elapsed;
      appearance(this.state,p);
      this.state.people.push(p);
      if (role==='archer'){this.startWildlifeScan(p);this.recordEvent('archer');}
      return p;
    }
    get center() { return this.state.campX ?? this.state.width / 2; }
    generateLandmarks() {
      const layout=typeof module!=='undefined' && module.exports ? require('./layout.js') : globalThis.classicMapLayout;
      return layout.fromSeed(this.state.seed,seedOf(this.state.seed));
    }
    makeWorld(landmarks) {
      const build=typeof module!=='undefined' && module.exports ? require('./world.js') : globalThis.makeClassicWorld;
      const layout=typeof module!=='undefined' && module.exports ? require('./layout.js') : globalThis.classicMapLayout;
      const {map,random}=layout.sceneLayout(this.state.seed,seedOf(this.state.seed));
      return build(this,landmarks||map,random);
    }
    updateGroveBounds() {
      const s=this.state;
      const ranges = new Map();
      function include(key,left,right){
        const r=ranges.get(key);
        if(r){r.left=Math.min(r.left,left);r.right=Math.max(r.right,right);}
        else ranges.set(key,{key,left,right});
      }
      let next=Infinity;
      for (const tree of s.sites) {
        if (tree.kind!=='forest' || (!tree.level && !tree.fellAt))continue;
        if(tree.fellAt)next=Math.min(next,tree.fellAt);
        // Legacy saves represented each stand of trees by a single sprite.
        include(tree.grove??tree.id,tree.x-4*WORLD_UNIT,tree.x+4*WORLD_UNIT);
      }
      for(const item of s.forestFoliage||[])include(item.grove,item.left,item.right);
      for(const item of s.forestFoliage||[]){
        const r=ranges.get(item.grove);
        const distance=Math.min(item.left-r.left,r.right-item.right)-item.padding;
        if(item.removeAt==null && distance<WORLD_UNIT){
          s.forestRng=(Math.imul(s.forestRng,1664525)+1013904223)>>>0;
          item.removeAt=s.elapsed+item.delay*(.5+s.forestRng/4294967296)+1;
          if(item.village){
            const camp=s.sites.find(b=>b.id===item.village);
            if(camp)camp.clearAt=item.removeAt;
          }
        }
        if(item.removeAt!=null)next=Math.min(next,item.removeAt);
      }
      s.forestExpiry=Number.isFinite(next)?next:null;
      s.groves=[...ranges.values()];
      s.regionVersion=2;
      const {width,groves}=s;
      const left=Math.max(0,...groves.filter(r=>r.right<this.center).map(r=>r.right));
      const right=Math.min(width,...groves.filter(r=>r.left>this.center).map(r=>r.left));
      this.recordEvent('forestSpan',Math.round((right-left)/WORLD_UNIT));
    }
    advanceForestEdges(){
      const s=this.state;
      if(s.forestExpiry==null || s.elapsed<s.forestExpiry)return;
      const previous=s.groves,retired=new Set();
      for(const tree of s.sites){
        if(tree.fellAt && s.elapsed>=tree.fellAt){
          retired.add(tree.grove??tree.id);delete tree.fellAt;tree.cleared=true;
        }
      }
      if(s.forestFoliage)s.forestFoliage=s.forestFoliage.filter(item=>item.removeAt==null || item.removeAt>s.elapsed);
      this.updateGroveBounds();
      // Older saves contain camp positions and tree roots, but no decoration
      // timers. Let their existing camps clear after their supporting trees fall.
      for(const village of s.sites){
        if(village.kind!=='village' || village.forestGrove!=null || village.cleared || village.clearAt)continue;
        if(!previous.some(r=>retired.has(r.key) && village.x>=r.left-2*WORLD_UNIT && village.x<=r.right+2*WORLD_UNIT))continue;
        if(!s.groves.some(r=>Math.min(village.x-r.left,r.right-village.x)>=3*WORLD_UNIT))village.clearAt=s.elapsed+6+this.random()*10;
      }
    }
    groundAt(x,potential=false,skipCamp=false) {
      const s=this.state;
      if (!s.groves) this.updateGroveBounds();
      if (s.groves.some(r => x>=r.left && x<=r.right)) return 'forest';
      if ((!skipCamp && Math.abs(x-this.center)<130) || s.sites.some(b => b.level && ['wall','tower','farm','farmField','portal','teleporter'].includes(b.kind) && Math.abs(x-b.x)<22)) return 'bare';
      if(!potential && s.fauna && this.grassAt && !this.grassAt(x))return 'bare';
      return 'grass';
    }
    get camp() { return this.state.sites.find(b => b.kind === 'camp'); }
    front(side) {
      return this.state.sites.filter(b => b.kind === 'wall' && b.level && b.side === side)
        .reduce((x, b) => (b.x - x) * side > 0 ? b.x : x, this.center + side * 4*WORLD_UNIT);
    }
    readWallEdges() {
      const outer={},intact={};
      for(const side of SIDE){
        let outside=null,defended=null;
        for(const wall of this.state.sites){
          if(wall.kind!=='wall' || wall.side!==side || (!wall.level && !wall.build))continue;
          if(!outside || (wall.x-outside.x)*side>0)outside=wall;
          const fraction=[0,.7,.5,.5,.4][wall.level];
          if((wall.build || wall.hp>=HP[wall.level]*fraction) && (!defended || (wall.x-defended.x)*side>0))defended=wall;
        }
        outer[side]=outside?.x??this.center+side*4*WORLD_UNIT;
        intact[side]=defended?.x??null;
      }
      return {outer,intact};
    }
    positionBorderBanners(deferRemoval=false) {
      const borders=this.state.wallBorders;
      for(const flag of this.state.sites.filter(b=>b.kind==='standard')){
        const edge=borders.outer[flag.side];
        if((edge-this.center)*flag.side>15*WORLD_UNIT){
          flag.hidden=false;
          flag.x=edge+flag.side*.75*WORLD_UNIT;
        }else if(deferRemoval && !flag.hidden){
          // Unity destroys an existing standard at the end of the frame.
          (borders.removeNextFrame??=[]).push(flag.id);
        }else flag.hidden=true;
      }
    }
    ensureWallBorders() {
      if(!this.state.wallBorders){
        this.state.wallBorders={...this.readWallEdges(),calculateIn:0,moveIn:0};
        this.positionBorderBanners();
      }
      return this.state.wallBorders;
    }
    wallsChanged() {
      const borders=this.ensureWallBorders();
      if(borders.calculateIn<=0)borders.calculateIn=Math.fround(.1);
    }
    advanceWallBorders(dt) {
      const borders=this.ensureWallBorders(),frame=Math.fround(dt);
      if(borders.removeNextFrame){
        for(const flag of this.state.sites){
          if(borders.removeNextFrame.includes(flag.id))flag.hidden=true;
        }
        delete borders.removeNextFrame;
      }
      if(borders.moveIn>0){
        borders.moveIn=Math.fround(borders.moveIn-frame);
        if(borders.moveIn<=0)this.positionBorderBanners(true);
      }
      if(borders.calculateIn>0){
        borders.calculateIn=Math.fround(borders.calculateIn-frame);
        if(borders.calculateIn<=0){
          Object.assign(borders,this.readWallEdges());
          borders.moveIn=5;
        }
      }
    }
    offer(b) {
      const s = this.state, camp = this.camp;
      if (b.kind==='portal' && !b.level && !b.collapsePending && !b.converted && !s.finalBattle) {
        return s.stone ? {label:'重建传送门遗址',cost:5,kind:'rebuildPortal'} :
          {label:'需要石工技术重建传送门',cost:0,disabled:true};
      }
      if (b.kind==='teleporter' && !b.build) {
        if (!b.level) return {label:'建立永久返回门',cost:5,kind:'linkRift'};
        if (b.linked && !s.sites.some(site=>site.id===b.linked && site.level && !site.build))
          return {label:'等待对岸传送门完工',cost:0,disabled:true};
        if (b.cooldown>0) return {label:'传送门恢复中 · '+Math.ceil(b.cooldown)+' 秒',cost:0,disabled:true};
        return {label:b.linked?'前往已连接的传送门':'打开传送视野',cost:1,kind:'travel'};
      }
      if (b.kind === 'camp' && b.level < b.maxLevel && b.cooldown > 0)
        return { label: '营地升级准备中 · ' + Math.ceil(b.cooldown) + ' 秒', cost: 0, disabled: true };
      if (b.kind === 'steed') {
        const parked=b.steed??(s.player.steed==='fast'?'regular':'fast');
        return {label:parked==='fast'?'换乘快马':'换乘普通马',cost:3};
      }
      if (!camp.level && b.kind !== 'camp') return null;
      if (b.build) return { label: '等待工匠施工', cost: 0, disabled: true };
      if (TOOLS[b.kind]) {
        if (b.kind === 'scythe' && camp.level < 3 || b.kind === 'shield' && camp.level < 6) return null;
        if (b.kind === 'shield' && (b.shieldSlot && (b.stock || s.people.some(p=>p.role==='knight' && p.shieldId===b.id)) ||
            s.people.filter(p=>p.role==='knight' && p.side===b.side).length+
            s.sites.filter(q=>q.kind==='shield' && q.side===b.side).reduce((n,q)=>n+q.stock,0)>=2)) return null;
        if (b.stock >= 4) return { label: '工具架已满', cost: 0, disabled: true };
        return { label: '购买' + TOOLS[b.kind].name, cost: TOOLS[b.kind].cost };
      }
      if (BUILDINGS[b.kind]) {
        if (b.kind==='wall' && b.wreckLevel && !b.level) {
          return {label:'修复损毁的城墙',cost:[0,1,1,2,4][b.wreckLevel],kind:'repairWreck'};
        }
        if (['wall','tower','farm'].includes(b.kind) && !b.level && this.groundAt(b.x)==='forest') return null;
        if (b.level >= b.maxLevel) return null;
        if (b.kind === 'catapult' && camp.level < 4) return null;
        if ((b.kind === 'camp' && b.level >= 4 || ['wall','tower'].includes(b.kind) && b.level >= 2) && !s.stone)
          return { label: '先在林中升级石工神龛', cost: 0, disabled: true };
        return { label: (b.level ? '升级' : '建造') + BUILDINGS[b.kind].name, cost: BUILDINGS[b.kind].costs[b.level] };
      }
      if (b.kind === 'stoneShrine' && !s.stone) return { label: '解锁石工技术', cost: 7 };
      if (b.kind.endsWith('Statue') && s.blessing[b.kind] < s.dayLength*2.5) return { label: b.kind === 'archerStatue' ? '供奉弓手神像' : '供奉工匠神像', cost: b.kind === 'archerStatue' ? 5 : 6 };
      if (b.kind === 'forest' && b.level) {
        if (!s.groves) this.updateGroveBounds();
        const r=s.groves.find(range=>range.key===(b.grove??b.id));
        if (r && Math.min(b.x-r.left,r.right-b.x)-6*WORLD_UNIT<4*WORLD_UNIT) return { label:'标记林缘树木',cost:1 };
      }
      if (b.kind === 'standard' && s.sites.some(p => p.kind === 'portal' && p.side === b.side && p.level)) {
        if (!b.hidden && this.rallyLeaders(b).length)
          return { label: '派骑士攻打传送门', cost: 4 };
      }
      return null;
    }
    interaction() {
      const s = this.state, x = s.player.x, options = [];
      if (s.travel) return {entity:s.sites.find(b=>b.id===s.travel.sourceId),kind:'arrival',label:'确定传送落点',cost:0,paid:0};
      for (const p of s.people) {
        if (p.role === 'merchant' && !p.delivery && !p.returning && !p.rest && this.inPaymentRange(p,x) && this.openShops().length)
          options.push({ x: p.x, entity: p, label: '请行商补货', kind: 'trade', cost: 4, paid: p.paid });
      }
      for (const b of s.sites) {
        if (Math.abs(b.x-x)>60 || !this.inPaymentRange(b,x) || !this.tutorialOffer(b)) continue;
        const o = this.offer(b);
        if (o) options.push({ x: b.x, entity: b, kind: b.kind, paid: b.paid, ...o });
      }
      options.sort((a, b) => Number(!!a.disabled) - Number(!!b.disabled) || Math.abs(a.x - x) - Math.abs(b.x - x));
      return options[0] ?? null;
    }
    prompt() {
      const o = this.interaction();
      return o && { label: o.label, cost: o.cost, paid: o.paid, kind: o.kind, disabled: !!o.disabled };
    }
    pay(o = this.interaction(), prepaid = false) {
      const s = this.state, p = s.player;
      if (o?.disabled) { this.say(o.label); return; }
      if (o?.kind==='arrival') { this.arrive(); return; }
      if (!prepaid && !p.coins) { this.say('钱袋空了。靠近有收入的居民，或回营领取税金。'); return; }
      if (!prepaid) p.coins--;
      if (!o) { this.tossWalletCoin(); return; }
      const b = o.entity;
      if (++b.paid < o.cost) return;
      b.paid = 0;
      if (o.kind==='rebuildPortal') {
        b.converted=true;
        const gate=this.site('teleporter',b.x,0,b.side);
        gate.totalWork=gate.build=40*.7;
        this.refreshBuilderOrders();
        this.say('工匠将重建传送门。'); return;
      }
      if (o.kind==='linkRift') {
        const original=s.sites.find(site=>site.id===b.sourceId && !site.linked);
        if (original) {
          b.build=b.totalWork=40*.7;
          b.expires=0;
          original.linked=b.id; b.linked=original.id;
          this.startPortalCooldown(original);
          this.refreshBuilderOrders();
          this.say('已选定永久出口，等待工匠施工。');
        }
        return;
      }
      if (o.kind==='travel') {
        const dest=s.sites.find(site=>site.id===b.linked && site.level && !site.build);
        if (dest) { p.x=dest.x; this.startPortalCooldown(dest); }
        else { s.travel={sourceId:b.id,cursorX:b.x,speed:0,remaining:15}; this.say('左右移动视野，投币键确认落点。'); }
        this.startPortalCooldown(b);
        return;
      }
      if (o.kind==='repairWreck') {
        b.totalWork=b.build=[0,10,30,50,80][b.wreckLevel]*.7;
        this.wallsChanged();
        this.refreshBuilderOrders(); return;
      }
      if (o.kind === 'trade') {
        const shops=this.openShops();
        if(shops.length){b.delivery=shops[Math.floor(this.random()*shops.length)].id;this.say('行商正带货前往工具架。');}
        return;
      }
      if (TOOLS[b.kind]) {
        stockOne(s,b);
        if(b.kind==='bow')this.noteTutorial('buyBow');
        if(b.kind==='hammer')this.noteTutorial('buyHammer');
        this.say(TOOLS[b.kind].name+'已上架。');return;
      }
      if (b.kind === 'camp') {this.complete(b);return;}
      if (b.kind === 'stoneShrine') {this.beginAutoBuild(b,6);this.say('石工神龛正在修建。');return;}
      if (b.kind === 'steed') {
        const parked=b.steed??(p.steed==='fast'?'regular':'fast');
        b.steed=p.steed;b.x=p.x;p.steed=parked;
        this.say(p.steed === 'fast' ? '已换乘快马。' : '已换乘普通马。'); return;
      }
      if (b.kind.endsWith('Statue')) {
        const charges=Math.ceil(Math.min(3,s.blessing[b.kind]/s.dayLength+1));
        s.blessing[b.kind]=charges*s.dayLength;
        if(b.kind==='builderStatue')for(const wall of s.sites.filter(q=>q.kind==='wall' && q.level))wall.repairOffered=true;
        b.level=1;this.say('神像已点亮，祝福还能维持 '+charges+' 个昼夜。');return;
      }
      if (b.kind === 'standard') { this.expedition(b.side); return; }
      if (b.kind==='wall' && !b.level)this.noteTutorial('wallOrder');
      const points={forest:[8],wall:[10,30,50,80],tower:[10,20,60,80],farm:[5,12],catapult:[10]};
      b.totalWork = b.build = (points[b.kind]?.[b.level]??10)*.7;
      if(b.kind==='wall')this.wallsChanged();
      this.refreshBuilderOrders();
      this.say('已安排' + (b.kind === 'forest' ? '伐木' : '施工') + '，工匠将前往现场。');
    }
    borrowCoinSlot() {
      const pool=this.state.coinPool??={next:0,free:[]};
      return pool.free.pop()??++pool.next;
    }
    recycleCoinSlot(item,key='poolSlot') {
      if(item?.[key]==null)return;
      this.state.coinPool.free.push(item[key]);
      delete item[key];
    }
    coinSlotX(slot) {
      const s=this.state;
      const loose=s.coins.find(c=>c.poolSlot===slot && !c.taken);
      if(loose)return loose.x;
      const flying=s.coinPickups?.find(f=>f.poolSlot===slot);
      if(flying){
        const owner=flying.owner?s.people.find(p=>p.id===flying.owner):s.player;
        if(!owner)return flying.x;
        const u=flying.duration?clamp(flying.elapsed/flying.duration,0,1):1;
        const curve=clamp((3-2*u)*u*u+3.063589096*u*(1-u)**2,0,1);
        return flying.x+(owner.x+owner.dir*flying.offsetX-flying.x)*curve;
      }
      const paid=s.tender?.flights?.find(f=>f?.poolSlot===slot);
      if(paid)return globalThis.classicTenderCoinPosition(paid,{x:paid.endX,y:paid.endY},s.elapsed).x;
      const carrier=s.enemies.find(e=>e.carriedCoinSlot===slot);
      return carrier?carrier.x+(carrier.dir||1)*.19*WORLD_UNIT:null;
    }
    coin(x, vx = 0, lock = .18, droppedByPlayer = false, y=9, vy=30, poolSlot) {
      const c={id:this.id(),x,y,vx,vy,lock,initialLock:lock,age:0,droppedByPlayer};
      c.poolSlot=poolSlot??this.borrowCoinSlot();
      this.state.coins.push(c);
      return c;
    }
    startPortalCooldown(gate) {
      gate.cooldown=70;
      (this.coolingPortals??=new Set()).add(gate);
    }
    advancePortalCooldowns(dt) {
      if(!this.coolingPortals?.size)return;
      const elapsed=Math.fround(dt);
      for(const gate of this.coolingPortals){
        gate.cooldown=Math.max(0,Math.fround(gate.cooldown-elapsed));
        if(gate.cooldown===0)this.coolingPortals.delete(gate);
      }
    }
    updateTravel(dt,input={},confirm=false) {
      const s=this.state, travel=s.travel;
      if (!travel) return false;
      // The scene advances the cursor's ground contact before reading this frame's input.
      const fixed=.02;
      const carry=travel.physicsRemainder??((this.previousFrameClock??0)%fixed);
      const total=carry+dt,steps=Math.floor((total+1e-9)/fixed);
      travel.physicsRemainder=Math.max(0,total-steps*fixed);
      const sim=cursorBody(s,travel);
      for(let i=0;i<steps;i++)sim.world.step(fixed,8,3);
      travel.cursorX=sim.origin+sim.body.getPosition().x*WORLD_UNIT;
      const axis=Math.sign(input.move||0),velocity=sim.body.getLinearVelocity().clone();
      if(axis>0)velocity.x=Math.min(15,velocity.x+20*dt);
      else if(axis<0)velocity.x=Math.max(-15,velocity.x-20*dt);
      else velocity.mul(.8);
      sim.body.setLinearVelocity(velocity);
      travel.speed=velocity.x*WORLD_UNIT;
      if(confirm && s.player.crowned){this.arrive();return true;}
      travel.remaining=Math.fround(travel.remaining-Math.fround(dt));
      if (travel.remaining<=0 || input.cancel || !s.player.crowned) {
        s.travel=null;this.say('传送视野已关闭。');return true;
      }
      return true;
    }
    arrive() {
      const s=this.state, t=s.travel;
      if (!t) return;
      const x=t.cursorX;
      s.travel=null;s.player.x=x;
      const linkable=!this.overlapsRiftSite(x);
      if (linkable) {
        const rift=this.site('teleporter',x);
        rift.expires=(s.frameClock??s.elapsed)+30; rift.sourceId=t.sourceId;
        (this.temporaryRifts??=new Set()).add(rift);
        this.say('已到达。30 秒内可在此投入五枚金币，建立永久返回门。');
      } else this.say('已到达。此处空间不足，无法建立永久出口。');
    }
    expireTemporaryRifts(now) {
      if(!this.temporaryRifts?.size)return;
      for(const rift of this.temporaryRifts) {
        if(rift.expires && Math.fround(now)<Math.fround(rift.expires))continue;
        if(rift.expires)this.state.sites=this.state.sites.filter(site=>site!==rift);
        this.temporaryRifts.delete(rift);
      }
    }
    overlapsRiftSite(x) {
      const s=this.state, camp=this.camp.level;
      const busy=s.sites.some(b=>{
        if(b.kind==='portal')return !b.level && !b.converted && !b.collapsePending && this.inPaymentRange(b,x,WORLD_UNIT);
        if(b.kind==='standard' && b.hidden || b.kind==='forest' && b.level<=0 ||
            b.kind==='stoneShrine' && s.stone || b.kind==='catapult' && camp<4 ||
            ['hammer','bow'].includes(b.kind) && camp<1 || b.kind==='scythe' && camp<3 ||
            b.kind==='shield' && camp<6)return false;
        return this.inPaymentRange(b,x,WORLD_UNIT);
      });
      return busy || s.people.some(p=>p.role==='merchant' && !p.departed && this.inPaymentRange(p,x,WORLD_UNIT));
    }
    rallyLeaders(flag) {
      const people=this.state.people;
      return people.filter(p=>p.role==='knight' && !p.captured && p.party===null &&
        Math.abs(p.x-flag.x)<=8*WORLD_UNIT &&
        people.some(a=>followsKnight(a,p)));
    }
    sendKnightToPortal(leader,side=leader.side) {
      const s=this.state;
      const portal=nearest(s.sites,leader.x,b=>b.kind==='portal' && !b.outerSpawner && b.level &&
        Math.sign(b.x-this.center)===Math.sign(leader.x-this.center));
      if(!portal)return;
      const party={id:this.id(),side,portal:portal.id,standOff:(2+2*this.random())*WORLD_UNIT};
      s.parties.push(party);
      leader.party=party.id;
      for(const archer of s.people.filter(a=>followsKnight(a,leader))){
        archer.party=party.id;archer.station=null;
      }
    }
    rememberFallingGate(gate) {
      const s=this.state;
      for(const party of s.parties.filter(p=>p.portal===gate.id)){
        const leader=s.people.find(p=>p.role==='knight' && p.party===party.id && !p.captured);
        if(!leader || !s.people.some(a=>followsKnight(a,leader)))continue;
        (this.recentGateCharges??=new Map()).set(leader.id,2);
      }
    }
    advanceKnightReturnFrame() {
      if(!this.recentGateCharges)return;
      for(const [leader,frames] of this.recentGateCharges){
        if(frames===1)this.recentGateCharges.delete(leader);
        else this.recentGateCharges.set(leader,frames-1);
      }
      if(!this.recentGateCharges.size)delete this.recentGateCharges;
    }
    resumeMenuCharges() {
      const s=this.state;
      for(const id of new Set(s.menuChargingKnights)){
        const leader=s.people.find(p=>p.id===id && p.role==='knight' && !p.captured);
        if(!leader || !s.people.some(a=>followsKnight(a,leader)))continue;
        const old=s.parties.find(p=>p.id===leader.party);
        if(old && s.sites.some(g=>g.id===old.portal && g.level))continue;
        if(old)s.parties=s.parties.filter(p=>p!==old);
        this.sendKnightToPortal(leader);
      }
      delete s.menuChargingKnights;
    }
    expedition(side) {
      const s = this.state;
      const flag=s.sites.find(b=>b.kind==='standard' && b.side===side);
      if (!flag || flag.hidden) return;
      const leaders=this.rallyLeaders(flag);
      for(const leader of leaders)this.sendKnightToPortal(leader,side);
      if(leaders.length) this.say(leaders.length+' 位骑士率部向'+(side>0?'东':'西')+'出征。');
    }
    save(forMenu=false) {
      const saved=persistentState(this.state);
      if(forMenu)delete saved.siegeWrecks;
      if(forMenu)saved.people=saved.people.map(person=>{
        if(person.role!=='archer')return person;
        const {wildlifeScan,coinScan,enemyScan,huntTarget,archerFlee,...archer}=person;
        return archer;
      });
      return JSON.stringify(saved);
    }
    static load(json,menuResume=false) {
      let s = typeof json === 'string' ? JSON.parse(json) : JSON.parse(JSON.stringify(json));
      const arrays = ['sites','people','enemies','animals','coins','shots','waves','parties'];
      const record = value => value && typeof value === 'object' && !Array.isArray(value);
      if (!s || s.version !== 1 || !record(s.player) || !record(s.blessing) ||
          ![s.player.x,s.player.coins,s.width,s.day,s.elapsed,s.time,s.dayLength,s.accumulator].every(Number.isFinite) ||
          s.width <= 0 || s.dayLength <= 0 || !arrays.every(k => Array.isArray(s[k]) && s[k].every(record)) ||
          !s.sites.some(b => b.kind === 'camp' && Number.isFinite(b.x)) || !['playing','won','lost'].includes(s.status))
        throw new Error('无法识别此存档');
      s=persistentState(s);
      const g = Object.create(ClassicGame.prototype);
      if(menuResume){
        delete s.siegeWrecks;
        // The native menu stores the remaining contents, not the opening coroutine.
        for(const spill of s.chestSpills||[]){
          if(spill.siteId==null)continue;
          const site=s.sites.find(b=>b.id===spill.siteId);
          if(site?.kind==='chest'){site.level=1;site.chestCoins=spill.count;}
          else if(site?.kind==='camp')s.tax=spill.count;
        }
        if(s.chestSpills)s.chestSpills=s.chestSpills.filter(spill=>spill.siteId==null);
        for(const site of s.sites){delete site.chestOpenedAt;delete site.chestEmptyAt;}
      }
      s.tools ??= [];
      const frameClock=s.frameClock??s.elapsed+(s.accumulator||0);
      if(s.fauna && !s.fauna.renderedGrowth){
        // Older grass deadlines use the fixed-step time saved alongside them.
        for(const cell of s.fauna.grass)cell.next+=frameClock-s.elapsed;
        s.fauna.renderedGrowth=true;
      }
      for(const harvest of s.harvests||[])if(harvest.readyAfter===undefined){
        harvest.readyAfter=frameClock+Math.max(0,harvest.next-s.elapsed);
        delete harvest.next;
      }
      for(const c of s.coins)if(c.droppedByPlayer && c.initialLock===5 && c.dropperUnlockAt===undefined)
        c.dropperUnlockAt=frameClock+Math.max(0,c.lock);
      s.bossDay ??= s.day + 3;
      s.payLatch = false;
      g.state = s;
      for(const site of s.sites)if(site.kind==='teleporter' && site.cooldown>0)
        (g.coolingPortals??=new Set()).add(site);
      towerPosts.restore(s,menuResume);
      appearance(s,s.player,true);
      for(const p of s.people){
        appearance(s,p);
        if(menuResume && p.role==='archer'){
          delete p.huntTarget;delete p.archerFlee;
          g.startWildlifeScan(p);
        }
        // Older demotions could leave an archer's balance and tax offer on the new peasant.
        if(p.role==='citizen' && p.stunned && p.held>residentCoinCapacity.citizen)
          g.replaceResidentRole(p,'citizen');
        if(p.role==='builder' && !p.workStage && p.workSiteId && p.task===p.workSiteId){
          const site=s.sites.find(b=>b.id===p.task);
          if(site && (site.build>0 || site.kind==='wall' && site.hp<site.maxHp))g.setBuilderOrder(p,site);
        }
      }
      if(s.regionVersion!==2)g.updateGroveBounds();
      if(!s.tutorial)s.tutorialDone=true;
      return g;
    }
    step(seconds, input = {}) {
      const s = this.state;
      if (!Number.isFinite(seconds) || seconds <= 0) return;
      if(s.status==='lost' || s.status==='won'){
        // The ending stops the director and player input while the battlefield
        // continues. Only defeat gives the existing enemies a retreat order.
        if(s.status==='lost' && !s.defeatRetreatOrdered)this.orderDefeatRetreat();
        if(this.temporaryRifts?.size){
          s.frameClock=(s.frameClock??s.elapsed)+Math.min(seconds,.25)*(s.crownTimeScale??1);
          this.expireTemporaryRifts(s.frameClock);
        }
        this.advancePortalCooldowns(Math.min(seconds,.25)*(s.crownTimeScale??1));
        s.accumulator+=Math.min(seconds,.25);
        while(s.accumulator+1e-10>=TICK){
          s.accumulator-=TICK;s.elapsed+=TICK;
          siegeDebris.advance(s,TICK);this.enemyTick(TICK);this.shotTick(TICK);this.waveTick(TICK);
        }
        return;
      }
      if(s.status!=='playing')return;
      this.advanceKnightReturnFrame();
      const dt=Math.min(seconds,1/3);
      this.previousFrameClock=s.frameClock??s.elapsed+(s.accumulator||0);
      s.frameClock=this.previousFrameClock+dt*(s.crownTimeScale??1);
      s.workerFrame=(s.workerFrame||0)+1;
      this.finishGrassRemoval();
      if(s.tutorial?.wallBuiltPending){
        delete s.tutorial.wallBuiltPending;
        this.noteTutorial('wallBuilt');
      }
      this.advanceWallBorders(s.frameClock-this.previousFrameClock);
      this.advanceBuilderPhysics(dt);
      s.accumulator += Math.min(seconds,.25);
      let tenderFrame=dt;
      const worldSteps=Math.floor((s.accumulator+1e-10)/TICK);
      const rideFrame=dt/Math.max(1,worldSteps);
      const startedTravelling=!!s.travel;
      while (s.accumulator + 1e-10 >= TICK && s.status === 'playing') {
        s.accumulator -= TICK;
        this.tick(TICK,input,tenderFrame,rideFrame,startedTravelling);
        tenderFrame=0;
      }
      if(!worldSteps)this.advanceRabbits(dt*(s.crownTimeScale??1));
      if(!worldSteps && s.intro?.stage!=='waiting' && s.intro?.stage!=='pan'){
        const elapsed=dt*(s.crownTimeScale??1);
        this.updateTender(elapsed,input);
        this.ride(elapsed,startedTravelling||s.travel?{}:input);
      }
      if(s.status==='playing'){
        this.expireTemporaryRifts(s.frameClock);
        this.advancePortalCooldowns(s.frameClock-this.previousFrameClock);
        this.advanceGrass(s.frameClock);
        this.advanceHarvests(s.frameClock);
        this.advanceChestSpills(s.frameClock);
        this.advanceBuilderWork(dt);
        this.advanceResidentTaxes(s.frameClock);
        this.updatePurse(s.frameClock-this.previousFrameClock);
      }
      delete this.previousFrameClock;
    }
    tick(dt,input,tenderFrame=dt,rideFrame=dt,startedTravelling=!!this.state.travel) {
      if(this.updateIntro(dt,input))input={};
      const s = this.state, p = s.player;
      const prev = s.time;
      const wasAttacking=this.raidIsAttacking();
      s.elapsed += dt;
      this.advanceForestEdges();
      if (s.intro?.clockStarted!==false) s.time += dt / s.dayLength;
      if (s.time >= 1) { s.time -= 1; this.dawn(); }
      else if (prev<0 && s.time>=0) this.sunriseRaid();
      // Scene clock boundaries, measured in local-game hours since 05:00.
      const nightStart = (21.5 - 5) / 24;
      if (prev < nightStart && s.time >= nightStart) this.nightfall();
      s.phase = s.time < .09 ? 'dawn' : s.time < .595 ? 'day' : s.time < nightStart ? 'dusk' : 'night';
      this.chooseDayProfile();
      this.camp.cooldown = Math.max(0, this.camp.cooldown - dt);
      s.messageTime = Math.max(0, s.messageTime - dt);
      for (const key of Object.keys(s.blessing)) s.blessing[key] = Math.max(0, s.blessing[key] - dt);
      p.grace = Math.max(0, p.grace - dt);
      if(tenderFrame)this.updateTender(tenderFrame,input);
      this.ride(rideFrame,(startedTravelling || s.travel) ? {} : input);
      this.advanceLooseBows(dt);
      s.aiClock -= dt;
      if (s.aiClock <= 0) { s.aiClock = .22; this.plan(); }
      siegeDebris.advance(s,dt);
      this.peopleTick(dt); this.enemyTick(dt); this.shotTick(dt); this.coinTick(dt);
      this.animalTick(dt,rideFrame,tenderFrame); this.siegeTick(dt); this.waveTick(dt); this.economyTick(dt);
      globalThis.classicBirds?.advance(s);
      this.updateVillages();
      this.checkRaidOutcome(wasAttacking);
    }
    dawn() {
      const s = this.state; s.day++;
      this.recordEvent('day');
      this.sunriseRaid();
      if (s.day > s.bossDay + 1) s.bossDay = s.day + 3 + Math.floor(this.random() * 2);
      this.say(s.kingdomSafe?'天亮了。可以返回营地。':'天亮了。守军仍在抵御敌人。');
    }
    advanceLegacyWave(dt) {
      const s = this.state;
      for (const w of s.waves) {
        w.timer -= dt;
        if (w.timer > 0) continue;
        w.timer = .7 + this.random() * .6; w.count--;
        let kind = 'greed';
        if (w.heavy && w.count === 0) kind = 'breeder';
        else if ((s.day >= 7 || s.destroyed >= 2) && w.count % 8 === 4) kind = 'floater';
        else if ((s.day >= 3 || w.retaliation) && w.count % 3 === 1) kind = 'masked';
        if (w.roster) kind = w.roster[w.total - w.count - 1];
        const hp = {greed:1, masked:4, floater:12, breeder:70}[kind];
        s.enemies.push({ id: this.id(), x: w.x, home: w.x, side: w.side, dir: -w.side, hp, maxHp: hp,
          kind, y: kind === 'floater' ? 39 : 0, action: 'walk', cooldown: .4,
          loot: '', flee: false, retaliation: w.retaliation, carryingPerson: null });
      }
      s.waves = s.waves.filter(w => w.count > 0);
    }
    plan() {
      const s = this.state, fronts = { '-1':this.front(-1), 1:this.front(1) };
      const leaders=new Map(s.people.filter(p=>p.role==='knight' && !p.captured).map(p=>[p.id,p]));
      this.ensureWallBorders();
      for(const p of s.people) {
        if(p.knightId && (p.role!=='archer'||!leaders.has(p.knightId))) p.knightId=null;
      }
      this.staffTowers();
      for(const k of leaders.values()){
        k.rank??=Array.from(leaders.values()).filter(other=>other.side===k.side && other.id<k.id).length;
        if(s.elapsed<(k.nextRecruit||0))continue;
        const need=4-s.people.filter(a=>followsKnight(a,k)).length;
        if(need<=0)continue;
        k.nextRecruit=s.elapsed+10;
        const available=s.people.filter(p=>p.role==='archer' && !p.captured && !p.knightId && !p.station && p.party===null)
          .sort((a,b)=>Math.abs(a.x-k.x)-Math.abs(b.x-k.x));
        for(const p of available.slice(0,Math.max(0,Math.min(need,available.length-1)))){
          if(Math.abs(p.x-k.x)<10*WORLD_UNIT){p.knightId=k.id;p.knightRoster=true;p.side=k.side;p.party=k.party;p.followGap=(.3+1.2*this.random())*WORLD_UNIT;}
        }
      }
      for (const party of s.parties) {
        const leader=s.people.find(p=>p.role==='knight' && !p.captured && p.party===party.id);
        if (!leader || !s.people.some(p=>followsKnight(p,leader)) ||
            !s.sites.some(b => b.id === party.portal && b.level)) {
          for (const p of s.people) if (p.party === party.id) { p.party = null; p.station = null; }
        }
      }
      s.parties = s.parties.filter(a => s.people.some(p => p.party === a.id));
      const assigned=this.assignBuilders();
      this.assignFarmers();
      for (const p of s.people) {
        if(p.role==='citizen')continue;
        if(p.role==='builder' && !p.captured && (p.workStage==='finishing' ||
            p.task && !assigned.has(p.id) && ['queued','walking'].includes(p.workStage)))continue;
        p.task = null;
        if (p.captured || p.stunned) continue;
        if (p.role==='archer' && leaders.has(p.knightId)){
          const leader=leaders.get(p.knightId);
          p.followGap??=(.3+1.2*this.random())*WORLD_UNIT;
          p.party=leader.party;p.goal=leader.x-(leader.dir||leader.side)*p.followGap;
          continue;
        }
        if (p.role==='knight' && p.party!=null) {
          const party = s.parties.find(a => a.id === p.party);
          const portal = party && s.sites.find(b => b.id === party.portal && b.level);
          if (portal) {
            party.standOff??=(2+2*this.random())*WORLD_UNIT;
            p.goal=clamp(p.x,portal.x-party.standOff,portal.x+party.standOff);
            p.knightState='charge';delete p.assembleAt;continue;
          }
        }
        if (p.role === 'vagrant') continue;
        delete p.bornAt;delete p.campId;
        if (p.role === 'builder') {
          const job=assigned.get(p.id);
          if(job)this.setBuilderOrder(p,job);
          else {delete p.workSiteId;delete p.workStage;this.planBuilderRest(p);}
        } else if (p.role === 'farmer') {
          const plot=s.sites.find(b=>b.id===p.plotId);
          p.rushHome=false;
          if(plot && s.kingdomSafe){p.task=plot.id;p.goal=plot.x;}
          else {
            const house=plot && s.sites.find(b=>b.id===plot.farmId);
            const lodge=house?.level>=2 && !house.build;
            p.rushHome=!s.kingdomSafe && !lodge;
            p.goal=(lodge?house.x:this.center)+Math.sin(p.id*1.7)*(lodge ? .5 : 2.5)*WORLD_UNIT;
          }
        } else if (p.role === 'knight') {
          const onGuard=s.time<0 || s.time>=16.5/24 || s.kingdomSafe===false;
          if(onGuard){
            const wall=s.sites.some(b=>b.kind==='wall' && b.level && b.side===p.side);
            p.goal=fronts[p.side]-(wall?p.side*(1.6+.5*p.rank)*WORLD_UNIT:0);
            p.knightState='guard';delete p.assembleAt;
          }else{
            const flag=s.sites.find(b=>b.kind==='standard' && b.side===p.side && !b.hidden);
            const at=flag?flag.x:fronts[p.side]+p.side*4*WORLD_UNIT;
            if(p.assembleAt!==at || s.elapsed>=(p.assemblyEnds??Infinity)){
              p.assembleAt=at;p.assemblyX=at+(2*this.random()-1)*WORLD_UNIT;delete p.assemblyEnds;
            }
            p.goal=p.assemblyX;p.knightState='assemble';
            if(Math.abs(p.x-p.goal)<=WORLD_UNIT/16)p.assemblyEnds??=s.elapsed+10;
          }
        }
      }
    }
    safeForHunting() {
      const s=this.state;
      return s.kingdomSafe??(s.phase!=='night');
    }
    staffTowers(retryOpen=false) {
      towerPosts.staff(this.state,retryOpen);
    }
    planFieldArcher(p) {
      if(p.archerFlee || p.coinFollow!=null)return;
      const s=this.state,now=s.elapsed,old=p.fieldOrder;
      if(old){
        if(old.standUntil!==undefined){
          if(now+1e-8<old.standUntil)return;
        }else{
          if(old.restUntil!==undefined){
            if(now<old.restUntil)return;
          }else if(old.arrived){
            old.restUntil=now+2+this.random()*(old.guarding?6:2)+TICK;
            return;
          }else if(old.guarding || now+1e-8<old.until)return;
          // GrabCoin is a non-interrupting transition from Hunt. The
          // movement order can finish and claim a coin even while shooting.
          if(!old.guarding && this.safeForHunting()){
            const loot=this.archerHuntCoin(p);
            if(loot){
              p.coinId=loot.id;loot.claim=p.id;loot.claimUntil=now+5;
              p.coinFollow=loot.poolSlot??=this.borrowCoinSlot();
              delete p.fieldOrder;
            }else old.standUntil=now+TICK;
            return;
          }
        }
      }
      // A new bow leaves the guard side unset until the first hunt or wall order.
      // Nightfall or a knight can assign a side before that order starts.
      if(p.side===0){
        const offset=p.x-this.center;
        p.side=Math.abs(offset)<10*WORLD_UNIT ? (this.random()<.5?-1:1) : Math.sign(offset);
      }
      const guarding=!this.safeForHunting(),edge=this.ensureWallBorders().outer[p.side];
      const order={guarding,arrived:false};
      if(guarding){
        order.speed=1.6;p.goal=edge-p.side*(1+this.random())*WORLD_UNIT;
      }else{
        if(this.huntGroves!==s.groves){
          this.huntGroves=s.groves;
          this.huntWest=Math.max(s.westLimit??0,...s.groves.filter(r=>r.right<this.center).map(r=>r.right));
          this.huntEast=Math.min(s.eastLimit??s.width,...s.groves.filter(r=>r.left>this.center).map(r=>r.left));
        }
        const quarry=p.huntTarget && s.animals.find(a=>a.id===p.huntTarget && a.hp>0);
        if(quarry && quarry.x>this.huntWest-12*WORLD_UNIT && quarry.x<this.huntEast+12*WORLD_UNIT){
          order.speed=1.6;p.goal=quarry.x;
        }else{
          const forest=p.side<0?this.huntWest:this.huntEast;
          order.speed=.65;p.goal=edge+(forest-edge)*this.random();
        }
        // At 30 Hz the float32 elapsed time first reaches 5 s on
        // step 151. The FSM checks transitions on the following update.
        order.until=now+5+2*TICK;
      }
      p.fieldOrder=order;
    }
    openShops() {
      const level=this.camp.level;
      return this.state.sites.filter(b=>!b.build && level &&
        (b.kind==='bow' || b.kind==='hammer' || b.kind==='scythe' && level>=3));
    }
    planPeasant(p,tools) {
      const s=this.state,now=s.elapsed;
      const order=p.peasantOrder??={scanAt:now+1-this.random(),globalAt:now+20,
        threatAt:now+(1-this.random())*.5};
      if(order.fleeUntil>now){
        p.goal=p.x+order.fleeDirection*WORLD_UNIT;
        return null;
      }
      delete order.fleeUntil;
      const border=this.ensureWallBorders().outer;
      if((p.x<=border[-1] || p.x>=border[1]) && now>=(order.threatAt??now)){
        order.threatAt=now+.5;
        const danger=s.enemies.some(e=>e.hp>0 && Math.abs(e.x-p.x)<=4*WORLD_UNIT && (e.y??0)<=6*WORLD_UNIT);
        if(danger){
          p.task=null;delete order.serial;delete order.idle;delete order.restUntil;
          order.fleeDirection=p.x<this.center?1:-1;order.fleeUntil=now+2+3*this.random();
          p.goal=p.x+order.fleeDirection*WORLD_UNIT;
          return null;
        }
      }
      const alive=t=>t.rack.toolSlots[t.slot]===t.item;
      let target=tools.find(t=>alive(t) && t.rack.id===p.task &&
        (order.serial===undefined || t.item.serial===order.serial));
      if(!target && p.task){
        p.task=null;delete order.serial;delete order.idle;delete order.restUntil;
      }
      if(!target && now>order.globalAt){
        order.globalAt=now+20;
        if(s.time>=0 && s.time<16.5/24){
          // FindObjectsOfType visits the newest cloned tools first. Only the
          // daytime, world-wide search makes a sixty-second friendly claim.
          for(const t of tools)if(alive(t) && !(t.item.claimUntil>now &&
            s.people.some(q=>q.id===t.item.claimBy && q.role==='citizen')) &&
            (!target || t.item.serial>target.item.serial))target=t;
          if(target){target.item.claimBy=p.id;target.item.claimUntil=now+60;}
        }
      }
      if(!target){
        if(now+1e-8>=order.scanAt){
          order.scanAt=now+1;
          order.nearby=tools.filter(t=>alive(t) && Math.abs(t.x-p.x)<=10*WORLD_UNIT)
            .map(t=>t.item.serial);
        }
        if(order.nearby?.length)target=tools.find(t=>alive(t) && order.nearby.includes(t.item.serial));
      }
      if(target){
        p.task=target.rack.id;order.serial=target.item.serial;p.goal=target.x;
        delete order.idle;delete order.restUntil;
        return target;
      }
      if(order.idle && Math.abs(p.x-p.goal)<=WORLD_UNIT/16){
        order.idle=false;order.restUntil=now+8+Math.floor(this.random()*12);
      }
      if(order.idle || now<(order.restUntil||0))return null;
      // Shop.Start registers the bow, then the hammer, when the two buildings
      // finish. Tutorial payment visibility does not affect this collection.
      const shopKinds=['bow','hammer','scythe'];
      const shops=this.openShops().sort((a,b)=>shopKinds.indexOf(a.kind)-shopKinds.indexOf(b.kind));
      if(shops.length)p.goal=shops[Math.floor(this.random()*shops.length)].x;
      else{
        const borders=this.ensureWallBorders().outer;
        p.goal=borders[-1]+this.random()*(borders[1]-borders[-1]);
      }
      order.idle=true;delete order.restUntil;
      return null;
    }
    assignFarmers() {
      const s=this.state;
      const farmers=registeredOrder(s,'farmerRegister',s.people.filter(p=>p.role==='farmer')).filter(p=>!p.captured);
      const fields=registeredOrder(s,'fieldRegister',s.sites.filter(b=>b.kind==='farmField' && !b.dead));
      const plots=fields.map(b=>b.id).join(','), people=farmers.map(p=>p.id);
      const prev=s.farmRoster,safe=!!s.kingdomSafe;
      if(prev?.plots===plots && prev.safe===safe && prev.people.length===people.length &&
          people.every((id,i)=>prev.people[i]===id))return;
      s.farmRoster={plots,people,safe};
      for(const p of farmers)if(p.plotId!=null && !fields.some(b=>b.id===p.plotId))p.plotId=null;
      if(!fields.length || !farmers.length)return;
      if(prev?.plots===plots && (!s.kingdomSafe || prev.safe) && people.every(id=>prev.people.includes(id)))return;
      const cost=(w,j)=>{
        const distance=Math.fround(Math.abs(farmers[w].x-fields[j].x)/WORLD_UNIT);
        const floor=Math.floor(distance);
        const rounded=distance-floor===.5 ? floor+(floor%2) : Math.round(distance);
        return 12-(fields[j].crop||0)+rounded;
      };
      // Only farmers receiving an actual column get a new order. In the
      // original a displaced incumbent can keep farming the same live plot.
      matchWork(farmers.length,fields.length,cost).forEach((column,worker)=>{
        if(column<fields.length)farmers[worker].plotId=fields[column].id;
      });
    }
    planVagrant(person) {
      const s=this.state;
      person.bornAt??=s.elapsed;
      let camp=person.campId && s.sites.find(b=>b.id===person.campId && b.level);
      if(!camp && !person.settler && s.elapsed-person.bornAt>50){
        camp=nearest(s.sites,person.x,b=>b.kind==='village' && b.level);
        person.campId=camp?.id;
      }
      if(person.wandering===undefined)person.wandering=person.wanderAt!==undefined && Math.abs(person.x-person.goal)>WORLD_UNIT/16;
      if(person.coinId || person.wandering)return;
      if(person.finishedWander){
        delete person.finishedWander;person.wanderRestUntil=s.elapsed+8;
      }
      if(person.wanderRestUntil!==undefined){
        if(s.elapsed<=person.wanderRestUntil)return;
        delete person.wanderRestUntil;person.wanderAt=s.elapsed+.3;
      }
      person.wanderAt??=s.elapsed+.3;
      if(s.elapsed<=person.wanderAt)return;
      person.wandering=true;delete person.wanderAt;
      person.goal=camp ? camp.x+(this.random()-.5)*8*WORLD_UNIT : person.x+(this.random()-.5)*WORLD_UNIT;
    }
    updateVillages() {
      const s=this.state;
      for(const camp of s.sites){
        if(camp.kind!=='village' || !camp.level)continue;
        camp.reviewAt??=s.elapsed+5;
        if(s.elapsed<camp.reviewAt)continue;
        const owned=s.people.filter(p=>p.role==='vagrant' && p.campId===camp.id);
        if(camp.pending==='spawn'){
          const person=this.person('vagrant',camp.x+WORLD_UNIT,camp.side);
          person.campId=camp.id;owned.push(person);
        }else if(camp.pending==='hunger'){
          const near=owned.filter(p=>Math.abs(p.x-camp.x)<5*WORLD_UNIT);
          if(near.length>2){s.people=s.people.filter(p=>p!==near[0]);}
        }
        const pending=camp.pending;
        camp.pending=null;camp.reviewAt=s.elapsed+5;
        if(!pending && owned.length<2){camp.pending='spawn';camp.reviewAt=s.elapsed+120;}
        else if(pending!=='hunger' && owned.length>2){camp.pending='hunger';camp.reviewAt=s.elapsed+10;}
      }
    }
    setBuilderOrder(p,job,reassigned=false) {
      const repair=!job.build;
      if(p.workSiteId!==job.id || p.jobRepair!==repair || !p.workStage || reassigned && p.workStage==='walking'){
        const offset=p.workOffset??(p.workOffset=this.random()*2-1);
        const position=job.kind==='forest'?(offset<0?-.35:.35):repair?-.5:.25*offset;
        const mirror=job.kind==='wall' || job.kind==='tower' ? job.side||1 : 1;
        const oldHammer=p.workSiteId===job.id && p.action==='work' && Number.isFinite(p.hammerTime);
        if(!oldHammer || !Number.isFinite(p.workX))p.workX=job.x+position*mirror*WORLD_UNIT;
        p.workStage=oldHammer?'working':'queued';
        p.workQueuedFrame=this.state.workerFrame||0;
        p.hammerRemaining=oldHammer?Math.max(0,.7-p.hammerTime):null;
        if(oldHammer){p.builderAtGoal=true;p.builderPhysicsGoal=p.workX;}
        delete p.hammerTime;
        p.jobRepair=repair;p.workSiteId=job.id;
      }
      p.task=job.id;
      if(p.workStage!=='queued')p.goal=p.workX;
      delete p.workerRest;
    }
    refreshBuilderOrders() {
      const assigned=this.assignBuilders(true);
      for(const p of this.state.people){
        const site=assigned.get(p.id);
        if(site)this.setBuilderOrder(p,site,true);
      }
    }
    advanceBuilderPhysics(dt) {
      const s=this.state;
      s.workerFixedRemainder=(s.workerFixedRemainder||0)+dt;
      const count=Math.floor((s.workerFixedRemainder+1e-10)/.02);
      s.workerFixedRemainder-=count*.02;
      if(!count)return;
      for(const p of s.people){
        if(p.role!=='builder' || p.captured)continue;
        for(let i=0;i<count;i++)this.marchPerson(p,.02);
        if(p.workStage!=='working' && p.workStage!=='finishing')p.action=Math.abs(p.vx||0)>1?'walk':'idle';
      }
    }
    advanceBuilderWork(dt) {
      const s=this.state;
      let reassign=false;
      for(const p of s.people){
        if(p.role!=='builder' || p.captured || !p.task || !p.workStage)continue;
        // Other workers already swinging when the final point lands wait
        // for their own stroke to finish. They do not credit this last swing.
        if(p.workStage==='finishing'){
          if(p.hammerRemaining>0){
            p.hammerRemaining=Math.fround(p.hammerRemaining-Math.fround(dt));continue;
          }
          p.task=null;delete p.workStage;p.action='idle';reassign=true;continue;
        }
        const site=s.sites.find(b=>b.id===p.task);
        const available=site && (p.jobRepair?site.level && !site.build && site.hp<site.maxHp:site.build>0);
        // A completed building keeps its component while its queued worker
        // travels. Trees disappear when cut, cancelling that walk immediately.
        const travelling=site && site.kind!=='forest' && (p.workStage==='queued' ||
          p.workStage==='walking' && (!p.builderAtGoal || Math.abs(p.goal-p.workX)>1e-6));
        if(!available && !travelling){p.task=null;delete p.workStage;reassign=true;continue;}
        if(p.workStage==='queued'){
          if(p.workQueuedFrame!==s.workerFrame){
            p.goal=p.workX;p.workStage='walking';p.builderAtGoal=false;
          }
          continue;
        }
        if(p.workStage==='walking'){
          if(!p.builderAtGoal || Math.abs(p.goal-p.workX)>1e-6)continue;
          p.workStage='working';p.hammerRemaining=null;
          p.dir=p.x<site.x?1:-1;
        }
        p.action='work';
        if(p.hammerRemaining!==null && p.hammerRemaining<=0){
          if(p.jobRepair){
            const rates=site.hp<HP[site.level]?[0,1,5,1,1]:[0,4,10,10,14];
            if(site.hp<HP[site.level])this.wallsChanged();
            site.hp=Math.min(site.maxHp,site.hp+rates[site.level]);
          } else {
            site.build-=.7;
            if(site.build<.00001)this.complete(site);
          }
          if(p.jobRepair?site.hp>=site.maxHp:!site.build){
            for(const other of s.people){
              if(other!==p && other.role==='builder' && other.workStage==='working' && other.workSiteId===site.id)
                other.workStage='finishing';
            }
            p.task=null;delete p.workStage;p.action='idle';reassign=true;continue;
          }
          p.hammerRemaining=null;
        }
        // Each original coroutine creates a fresh float countdown for its next
        // stroke, yields after subtracting deltaTime, and credits on the resume.
        if(p.hammerRemaining===null){
          p.strokesBeforeMoving=(p.strokesBeforeMoving||0)-1;
          if(p.strokesBeforeMoving<=0){
            p.workOffset=this.random()*2-1;p.strokesBeforeMoving=2+Math.floor(this.random()*2);
          }
          p.hammerRemaining=Math.fround(.7);
        }
        p.hammerRemaining=Math.fround(p.hammerRemaining-Math.fround(dt));
      }
      if(reassign)this.refreshBuilderOrders();
    }
    planBuilderRest(person) {
      const s=this.state, shelter=s.time<0 || s.time>=16.5/24;
      let rest=person.workerRest;
      if(!rest || rest.shelter!==shelter || rest.until!=null && s.elapsed>=rest.until){
        let anchor=person.x, range=.3;
        if(shelter){
          anchor=this.center;range=3;
          for(const site of s.sites){
            if(site.kind==='farm' && site.level===2 && !site.build &&
                Math.abs(site.x-person.x)<Math.abs(anchor-person.x))anchor=site.x;
          }
        }
        rest=person.workerRest={shelter,goal:anchor+(this.random()*2-1)*range*WORLD_UNIT,until:null};
      }
      person.goal=rest.goal;
      if(rest.until==null && Math.abs(person.x-rest.goal)<=WORLD_UNIT/16){
        rest.until=s.elapsed+(shelter?5+3*this.random():2);
      }
    }
    assignBuilders(reassignQueued=false) {
      const s=this.state, assigned=new Map(), slots=[];
      const crew=registeredOrder(s,'builderRegister',s.people.filter(p=>p.role==='builder'))
        .filter(p=>!p.captured && p.workStage!=='finishing');
      const open=s.sites.filter(b=>{
        if(b.autoNext)return false;
        const repair=b.kind==='wall' && b.level && !b.build;
        if(!repair)return b.build>0;
        b.maxHp=s.blessing.builderStatue>0?Math.floor(HP[b.level]*1.8):HP[b.level];
        if(b.hp>=b.maxHp){b.repairOffered=false;return false;}
        if(s.kingdomSafe)b.repairOffered=true;
        return b.repairOffered;
      });
      const sites=registeredOrder(s,'workRegister',open);
      if(!crew.length || !sites.length)return assigned;
      const west=nearest(s.sites,this.center,b=>b.kind==='portal' && b.level && b.side===-1);
      const east=nearest(s.sites,this.center,b=>b.kind==='portal' && b.level && b.side===1);
      for(const b of sites){
        if(west && b.x<=west.x+8*WORLD_UNIT || east && b.x>=east.x-8*WORLD_UNIT)continue;
        const repair=b.kind==='wall' && b.level && !b.build;
        let count=b.kind==='forest'?1:2;
        for(const person of crew){
          // A real job notification can replace a walking order. The periodic
          // AI pass keeps every order that was actually delivered, including
          // an older, unmatched one. Arrivals do not recheck the slot limit.
          if(person.workSiteId===b.id && (person.workStage==='working' ||
              !reassignQueued && (person.workStage==='queued' || person.workStage==='walking'))){
            assigned.set(person.id,b);count--;
          }
        }
        for(let num=count;num>0;num--)slots.push({site:b,priority:10*num+(repair?-20:0)});
      }
      const free=crew.filter(p=>!assigned.has(p.id) && (reassignQueued ||
        !p.task || p.workStage!=='queued' && p.workStage!=='walking'));
      if(!free.length || !slots.length)return assigned;
      const cost=(w,j)=>Math.floor(Math.abs(free[w].x-slots[j].site.x)/WORLD_UNIT)-slots[j].priority;
      const choices=matchWork(free.length,slots.length,cost);
      choices.forEach((column,worker)=>{
        if(column<slots.length)assigned.set(free[worker].id,slots[column].site);
      });
      return assigned;
    }
    beginAutoBuild(site,points) {
      site.totalWork=points*.7;site.build=(points-1)*.7;
      site.autoNext=this.state.elapsed+1;
    }
    townTick() {
      const s=this.state;
      for(const site of s.sites) {
        if(site.autoNext && s.elapsed>site.autoNext+1e-8 && site.build>0){
          // Each automatic construction stroke begins a new WaitForSeconds.
          site.build-=.7;site.autoNext=s.elapsed+1;
          if(site.build<.00001)this.complete(site);
        }
        if(site.restock && s.elapsed>=site.restock.next){
          if(site.stock<4){stockOne(s,site);site.restock.left--;}
          site.restock.next+=.2;
          if(!site.restock.left || site.stock>=4)delete site.restock;
        }
      }
      if(s.tutorialDone && Number.isFinite(s.merchantSpawn) && !s.people.some(p=>p.role==='merchant')){
        s.merchantAt??=s.elapsed+10;
        if(s.elapsed>=s.merchantAt){
          const trader=this.person('merchant',s.merchantSpawn);
          trader.paid=0;trader.rest=0;delete s.merchantAt;
        }
      }
    }
    moveMerchant(p,dt) {
      const s=this.state, shop=p.delivery && s.sites.find(b=>b.id===p.delivery);
      // Saves written before the spawner was modeled can still contain a returning merchant.
      if(p.rest>0){p.rest=0;p.returning=true;}
      if(shop) {
        p.goal=shop.x;
        if(walk(p,p.goal,.6*WORLD_UNIT,dt)<2){
          p.action='idle';p.unloadAt??=s.elapsed+1;
          if(s.elapsed>=p.unloadAt && !p.returnAt){
            if(shop.stock<4)shop.restock={left:4-shop.stock,next:s.elapsed};
            p.returnAt=s.elapsed+1;this.say('行商已抵达'+TOOLS[shop.kind].name+'摊。');
          }
          if(p.returnAt && s.elapsed>=p.returnAt){p.delivery=null;p.returning=true;}
        }else p.action='walk';
        return;
      }
      if(p.returning){
        p.action='walk';
        if(walk(p,p.home,.6*WORLD_UNIT,dt)<2){s.merchantSpawn=p.home;p.departed=true;}
        return;
      }
      if(Math.abs(s.player.x-p.x)<2*WORLD_UNIT){p.action='idle';p.haltUntil=s.elapsed+2;return;}
      if(s.elapsed<(p.haltUntil||0) || s.elapsed<(p.wanderAt||0)){p.action='idle';return;}
      if(p.wanderX==null){
        const edges=(s.groves||[]).filter(r=>(r.left-this.center)*p.side>0);
        const edge=edges.length ? (p.side<0?Math.max(...edges.map(r=>r.right)):Math.min(...edges.map(r=>r.left))) : p.home;
        p.wanderX=p.home+(edge+p.side*10*WORLD_UNIT-p.home)*this.random();
      }
      p.goal=p.wanderX;p.action='walk';
      if(walk(p,p.goal,.6*WORLD_UNIT,dt)<2){p.wanderX=null;p.wanderAt=s.elapsed+10;}
    }
    peopleTick(dt) {
      const s = this.state;
      this.townTick();
      let toolsWithinReach;
      for (const p of s.people) {
        if (p.captured) continue;
        p.timer -= dt; p.invulnerable = Math.max(0, p.invulnerable - dt);
        if(p.stunned){
          if(p.shove)this.advanceStunShove(p);
          this.offerResidentTaxes(p);
          if(!p.invulnerable){
            delete p.stunned;p.action='idle';
            const lost=p.ownDroppedBow && s.tools.find(t=>t.id===p.ownDroppedBow && t.stock>0);
            delete p.ownDroppedBow;
            if(lost){
              p.task=lost.id;p.goal=lost.x;p.leaveStun=true;
            }
          }
          else p.action=p.invulnerable<1?'getup':'stunned';
          continue;
        }
        if(p.role==='vagrant' && this.duckFromRaider(p)){this.collectForPerson(p);continue;}
        if (p.role === 'merchant') {
          this.moveMerchant(p,dt);
          this.followMerchant(p,dt);
          continue;
        }
        let citizenTarget;
        if(p.role==='citizen'){
          toolsWithinReach??=residentTools(s);
          citizenTarget=this.planPeasant(p,toolsWithinReach);
        }
        const target = p.role==='citizen' ? citizenTarget?.rack :
          p.task && (s.sites.find(b => b.id === p.task) || s.tools.find(b => b.id === p.task));
        const builder=p.role==='builder';
        const distance=builder?Math.abs(p.x-p.goal):
          p.role==='citizen' && target?.flight?this.chaseLooseBow(p,target,dt):this.marchPerson(p,dt);
        if(!builder)p.action=distance>2?'walk':'idle';
        if(p.role==='citizen'){
          const touched=this.touchingTool(p,citizenTarget,toolsWithinReach);
          if(touched){
            touched.rack.toolSlots[touched.slot]=null;
            this.equipCitizen(p,touched.rack);
            continue;
          }
        }
        if(p.role==='farmer') {
          const working=s.kingdomSafe && target?.kind==='farmField' && distance<6 && Math.abs(p.x-target.x)<6;
          if(working){
            if(p.workingPlot!==target.id){p.workingPlot=target.id;p.tendAt=s.elapsed+3;}
            p.action='work';
            if(s.elapsed>=p.tendAt){this.tendPlot(target);p.tendAt+=6;}
          }else{p.workingPlot=null;p.tendAt=0;}
        }
        this.soldierTick(p,distance,dt);
        this.collectForPerson(p);
        this.offerResidentTaxes(p);
      }
      if(this.previousFrameClock===undefined)this.advanceResidentTaxes(s.elapsed);
      s.tools = s.tools.filter(tool => tool.stock > 0);
      if(s.people.some(p=>p.departed))s.people=s.people.filter(p=>!p.departed);
    }
    complete(b) {
      const s = this.state; b.build = 0;delete b.autoNext;
      if (b.kind === 'forest') {
        b.level=0;
        // Both native falls call FadeOutTree at 3 seconds and destroy the tree one second later.
        b.fellAt=s.elapsed+4;
        this.updateGroveBounds();
        const coins=1+Math.floor(this.random()*2);
        for(let i=0;i<coins;i++)this.coin(b.x,0,.8,false,.125*WORLD_UNIT,0).nobodyUntil=.8;
        return;
      }
      if (b.kind==='wall' && b.wreckLevel) { b.level=b.wreckLevel;b.wreckLevel=0; }
      else if (b.level < b.maxLevel) b.level++;
      if(b.kind==='farm')b.farmBuiltAt=s.elapsed;
      if(b.kind==='tower')this.staffTowers();
      if(['bow','hammer','scythe','wall','farm'].includes(b.kind) || (b.kind==='camp' && b.level===4))this.clearGrassFootprints(b);
      if (b.kind === 'camp') {
        b.cooldown = b.level===1?232:60;
        if(b.level===1){
          for(const shop of s.sites.filter(q=>q.kind==='bow' || q.kind==='hammer'))this.beginAutoBuild(shop,4);
          this.noteTutorial('fire');this.recordEvent('campfire');this.say('营火已点亮，弓摊和锤摊正在搭建。');return;
        }
        if(b.level===3)this.beginAutoBuild(s.sites.find(q=>q.kind==='scythe'),4);
        if(b.level===4 || b.level===6)this.beginAutoBuild(this.site('keepScaffold',b.x),10);
        const wallLevel=b.level===3?1:b.level===5?3:0;
        for(const side of SIDE) if(wallLevel) {
          for(const kind of (wallLevel===3?['wall','tower']:['wall'])) {
            const target=nearest(s.sites,this.center,q=>q.kind===kind && q.side===side && Math.abs(q.x-this.center)<=12*WORLD_UNIT);
            const level=kind==='wall'?wallLevel:2;
            if(target && target.level<level) {
              target.level=level;target.build=0;target.paid=0;target.wreckLevel=0;
              if(kind==='tower')this.staffTowers();
              if(kind==='wall')this.clearGrassFootprints(target);
              if(kind==='wall'){target.hp=target.maxHp=HP[level];this.wallsChanged();this.recordEvent?.('freeWall');}
            }
          }
        }
      }
      if (b.kind === 'wall') {
        b.hp=b.maxHp=HP[b.level];
        if(s.tutorial && !s.tutorialDone && !s.tutorial.done.includes('wallBuilt'))s.tutorial.wallBuiltPending=true;
      }
      if (b.kind === 'catapult') { b.hp = b.maxHp = 4; }
      if (b.kind==='stoneShrine'){s.stone=true;this.say('石工神龛已建成。');return;}
      if (TOOLS[b.kind] || b.kind==='keepScaffold')return;
      this.say((BUILDINGS[b.kind]?.name || '建筑') + '已建成。');
    }
    offerResidentTaxes(p) {
      const s=this.state;
      if(p.taxOffer || !(p.held>1) || s.player.running || !residentCoinCapacity[p.role])return;
      if(p.role==='archer'){
        const archer=towerPosts.position(s,p)||p;
        // The rider's trigger is offset 0.05 world units toward the horse's tail.
        const dx=(s.player.x-archer.x)/WORLD_UNIT-.05*(s.player.dir||1);
        const gapX=Math.max(0,Math.abs(dx)-.37-.165);
        const bottom=(archer.y||0)/WORLD_UNIT,kingY=(s.player.y||0)/WORLD_UNIT;
        const gapY=Math.max(0,bottom-kingY-1.18,kingY+.04-bottom-.64);
        if(gapX*gapX+gapY*gapY>.02*.02)return;
      }else if(Math.abs(s.player.x-p.x)>=31)return;
      const now=this.previousFrameClock===undefined?s.elapsed:s.frameClock;
      p.taxOffer={next:now+.4,left:null};
    }
    advanceResidentTaxes(now) {
      // Each WaitForSeconds resumes at the first render frame beyond its deadline.
      const s=this.state;
      for(const p of s.people){
        const offer=p.taxOffer;
        if(!offer || p.captured || now<=offer.next+1e-8)continue;
        offer.left??=p.held-1;
        if(offer.left<=0 || p.held<=1){p.taxOffer=null;continue;}
        const vx=(1.1+this.random())*(s.player.x<p.x?-1:1)*WORLD_UNIT;
        const coin=this.coin(p.x,vx,.6,false,.2*WORLD_UNIT,2.5*WORLD_UNIT);
        coin.taxPayer=p.id;coin.nobodyUntil=.6;coin.royalClaimUntil=5.6;
        p.held--;offer.left--;
        offer.next=now+.1;
      }
    }
    growPlot(house,side,index) {
      const s=this.state;
      if (index>(house.level===1?2:3)) return null;
      const x=house.x+(side<0?-1.5:2.5)*WORLD_UNIT+side*(index-1)*2.75*WORLD_UNIT;
      if(s.groves.some(r=>x+WORLD_UNIT>r.left && x-WORLD_UNIT<r.right))return null;
      const existing=s.sites.find(b=>b.kind==='farmField' && !b.dead && Math.abs(b.x-x)<2*WORLD_UNIT);
      if(existing)return existing.farmId===house.id?existing:null;
      const overlaps=s.sites.some(b=>{
        const half=b.kind==='camp'?2:(b.kind==='wall' && b.level)? .75 :
          ['hammer','bow','scythe'].includes(b.kind) && b.level?1.25:0;
        return half>0 && Math.abs(b.x-x)<(1+half)*WORLD_UNIT;
      });
      if(overlaps)return null;
      const field=this.site('farmField',x,0,side);
      field.farmId=house.id;field.index=index;field.crop=0;field.lastTended=s.elapsed;field.decaysAt=s.elapsed;
      this.assignFarmers();
      return field;
    }
    tendPlot(field) {
      const s=this.state;
      if(!field.level || field.firstTendAfterLoad){
        this.clearGrassFootprints(field);delete field.firstTendAfterLoad;
      }
      field.level=1;field.decayed=false;field.lastTended=s.elapsed;field.decaysAt=s.elapsed+240;
      field.crop=(field.crop||0)+1;
      if(field.crop===12){
        field.crop=0;
        this.dropHarvestCoin(field);
        const now=s.frameClock??s.elapsed+(s.accumulator||0);
        (s.harvests??=[]).push({x:field.x,id:field.id,remaining:3,readyAfter:now+.1});
      }
      if(!field.child)this.extendFarm(field);
    }
    dropHarvestCoin(field) {
      const vx=(this.random()-.5)*3*WORLD_UNIT;
      const x=field.x+(this.random()-.5)*2*WORLD_UNIT;
      const coin=this.coin(x,vx,.7,false,0,3.5*WORLD_UNIT);
      coin.harvest=field.id;coin.nobodyUntil=.7;
    }
    advanceHarvests(now) {
      const s=this.state;
      if(!s.harvests?.length)return;
      for(const harvest of s.harvests){
        if(now<=harvest.readyAfter+1e-8)continue;
        this.dropHarvestCoin(harvest);
        harvest.remaining--;harvest.readyAfter=now+.1;
      }
      s.harvests=s.harvests.filter(h=>h.remaining>0);
    }
    extendFarm(field) {
      const house=this.state.sites.find(b=>b.id===field.farmId);
      if (house && !field.child) field.child=this.growPlot(house,field.side,field.index+1)?.id;
    }
    economyTick(dt) {
      const s=this.state;
      this.checkChestContacts();
      s.economyScan=(s.economyScan||0)-dt;
      if (s.economyScan>0) return;
      s.economyScan=.25;
      const elapsed=s.elapsed;
      for(const b of s.sites) {
        if(b.kind==='village' && b.clearAt && elapsed>=b.clearAt) {b.level=0;b.cleared=true;b.clearAt=0;}
        if(b.kind==='farm' && b.level && elapsed>=(b.checkFieldsAt||0)) {
          b.checkFieldsAt=elapsed+10;
          for(const side of SIDE) if(!s.sites.some(p=>p.farmId===b.id && p.side===side && p.index===1)) this.growPlot(b,side,1);
        }
        if(b.kind==='farmField' && elapsed>=(b.decaysAt??b.lastTended+240)){
          b.decaysAt=elapsed+240;
          if(!b.decayed){b.decayed=true;b.withered=(b.crop||0)>6;b.crop=0;}
          else if(!b.child){b.dead=true;}
        }
      }
      if(s.sites.some(b=>b.dead)){
        const removed=new Set(s.sites.filter(b=>b.dead).map(b=>b.id));
        s.sites=s.sites.filter(b=>!b.dead);
        for(const b of s.sites)if(removed.has(b.child))b.child=null;
      }
      for(const coin of s.coins)this.collectResidentCoin(coin);
      s.coins=s.coins.filter(c=>!c.taken);
    }
    collectResidentCoin(coin) {
      if(coin.claim || coin.waterBound || coin.hunt || coin.age<(coin.nobodyUntil||0) ||
         coin.age<coin.royalClaimUntil || coin.lock>0 && !coin.droppedByPlayer || coin.taken)return;
      const holder=nearest(this.state.people,coin.x,p=>residentCoinCapacity[p.role] && !p.captured && !p.stunned &&
        !(coin.taxPayer===p.id && coin.age<.6) && fieldCoins.reachesPerson(coin,p));
      if(holder)this.receiveResidentCoin(coin,holder);
    }
    receiveResidentCoin(coin,p) {
      this.collectFieldCoin(coin,p);
      const capacity=residentCoinCapacity[p.role]??(p.role==='knight'?8:1);
      p.held=Math.min(capacity,(p.held??0)+1);
      if(p.role==='knight')p.rallyAt=this.state.elapsed;
    }
    replaceResidentRole(p,role) {
      // The replacement prefab receives the old balance through Wallet.set_coins.
      // The old wallet's in-progress tax coroutine belongs to the destroyed actor.
      p.role=role;
      delete p.peasantOrder;
      delete p.duckScanAt;delete p.ducking;
      delete p.wildlifeScan;delete p.coinScan;delete p.enemyScan;delete p.archerFlee;
      if(role==='archer')this.startWildlifeScan(p);
      delete p.fieldOrder;delete p.huntTarget;delete p.fieldStep;delete p.coinFollow;delete p.coinReached;
        delete p.wandering;delete p.finishedWander;delete p.wanderRestUntil;delete p.wanderAt;
      p.held=Math.min(p.held??0,residentCoinCapacity[role]??(role==='knight'?8:1));
      p.taxOffer=null;
    }
    touchingTool(person,assigned,items) {
      const touching=t=>{
        if(!t || t.rack.toolSlots[t.slot]!==t.item || !t.rack.stock)return false;
        if(t.rack.flight)return this.touchesLooseBow(person,t.rack);
        const type=TOOLS[t.rack.kind],center=t.x+type.triggerX*WORLD_UNIT;
        return Math.abs(person.x-center)<=type.reach*WORLD_UNIT;
      };
      if(touching(assigned))return assigned;
      return items.find(touching);
    }
    equipCitizen(p,target) {
      const s=this.state;
      delete p.bowStep;delete p.leaveStun;
      target.stock--;this.replaceResidentRole(p,TOOLS[target.kind].role);p.timer=0;p.side=target.side||p.side;
      if(p.role==='archer' || p.role==='builder') this.noteTutorial(p.role);
      if(p.role==='knight'){
        if(target.shieldSlot){
          p.shieldId=target.id;delete target.shieldBroken;target.bannerRaisedAt=s.frameClock??s.elapsed;
        }
        p.rank=s.people.filter(other=>other.role==='knight' && other.side===p.side).length-1;
        p.timer=0;
      }
      if (p.role === 'archer') {
        this.recordEvent('archer');
        p.side=0;
      }
      p.task=null;
      if(p.role==='builder')this.refreshBuilderOrders();
      if(p.role==='farmer'){p.plotId=null;this.assignFarmers();}
    }
    checkChestContacts() {
      const s=this.state,now=s.frameClock??s.elapsed;
      for(const site of s.sites){
        if(site.kind!=='camp' && site.kind!=='chest')continue;
        if(site.chestEmptyAt!==undefined && now>=site.chestEmptyAt+11){
          delete site.chestOpenedAt;delete site.chestEmptyAt;
        }
        const camp=site.kind==='camp';
        const count=camp?s.tax:site.level?(site.chestCoins??8):0;
        if(!count)continue;
        const x=site.x+(camp?1.5*WORLD_UNIT:0);
        const rider=s.player.x-.05*(s.player.dir||1)*WORLD_UNIT;
        if(Math.abs(rider-x)>.87*WORLD_UNIT)continue;
        if(camp)s.tax=0;
        else {site.level=0;delete site.chestCoins;this.say('林中宝箱打开了。');}
        site.chestOpenedAt=now;delete site.chestEmptyAt;
        (s.chestSpills??=[]).push({siteId:site.id,x,count,next:now+.4});
      }
    }
    advanceChestSpills(now) {
      const s=this.state;
      if(!s.chestSpills?.length)return;
      for(const spill of s.chestSpills){
        if(spill.siteId==null || now<=spill.next+1e-8)continue;
        // Unity resumes a wait on a rendered frame. Contents decrement after the
        // post-drop wait, so a menu save made during it still owns that coin.
        if(spill.released && --spill.count===0){
          const site=s.sites.find(b=>b.id===spill.siteId);
          if(site)site.chestEmptyAt=now;
          continue;
        }
        this.dropChestCoin(spill.x);spill.released=true;spill.next=now+.1;
      }
      s.chestSpills=s.chestSpills.filter(spill=>spill.count>0);
    }
    dropChestCoin(x) {
      const c=this.coin(x,(this.random()-.5)*6*WORLD_UNIT,.7,false,.25*WORLD_UNIT,3*WORLD_UNIT);
      c.nobodyUntil=.7;c.royalClaimUntil=5.7;
    }
    collectFieldCoin(c,wallet){
      c.taken=true;
      const s=this.state,royal=wallet===s.player;
      const offsetX=(royal?.125:wallet.role==='knight'?.2:0)*WORLD_UNIT;
      const offsetY=(royal?.79:.2)*WORLD_UNIT;
      const distance=Math.hypot(wallet.x+wallet.dir*offsetX-c.x,offsetY-c.y);
      const poolSlot=c.poolSlot??this.borrowCoinSlot();delete c.poolSlot;
      (s.coinPickups??=[]).push({id:c.id,poolSlot,owner:royal?0:wallet.id,x:c.x,y:c.y,offsetX,offsetY,
        elapsed:0,duration:distance/(5*WORLD_UNIT)});
    }
    collectUnlockedDrops(previousFrame){
      const s=this.state,p=s.player;
      let collected=false;
      for(const c of s.coins){
        const opening=c.opening && c.fieldSettled && c.lock<=0;
        if(!opening && (c.dropperUnlockAt===undefined || previousFrame<c.dropperUnlockAt))continue;
        if(c.taken || c.waterBound || !fieldCoins.reachesRider(c,p))continue;
        this.collectFieldCoin(c,p);p.coins=Math.min(1000,p.coins+1);collected=true;
      }
      if(collected)s.coins=s.coins.filter(c=>!c.taken);
    }
    coinTick(dt) {
      const s = this.state, p = s.player;
      if(s.coinPickups?.length){
        for(const f of s.coinPickups){
          f.elapsed+=dt;if(f.elapsed>=f.duration)this.recycleCoinSlot(f);
        }
        s.coinPickups=s.coinPickups.filter(f=>f.elapsed<f.duration);
      }
      if(s.chestSpills?.length){
        for(const spill of s.chestSpills)if(spill.siteId==null && s.elapsed>=spill.next){
          this.dropChestCoin(spill.x);spill.next+=.1;spill.count--;
        }
        s.chestSpills=s.chestSpills.filter(spill=>spill.count>0);
      }
      for (const c of s.coins) {
        c.age+=dt; c.lock-=dt;
        if(fieldCoins.advance(c,dt) && c.droppedByPlayer && !c.hitGround && !c.taken && !c.waterBound) {
          c.hitGround=true;this.recordEvent('playerCoinHitGround');
        }
        if(!c.opening && !c.friendlyClaimedByRider && c.age>121+(c.initialLock??0)){
          c.taken=true;this.recycleCoinSlot(c);
        }
        const fieldPickup=c.dropperUnlockAt===undefined || this.previousFrameClock===undefined;
        if(fieldPickup && !c.taken && !c.waterBound && c.lock<=0 && c.age>=(c.nobodyUntil||0) && fieldCoins.reachesRider(c,p)) {
          this.collectFieldCoin(c,p);p.coins=Math.min(1000,p.coins+1);
        }
        if(c.friendlyClaimedByRider && !c.taken)this.collectResidentCoin(c);
      }
      s.coins=s.coins.filter(c=>!c.taken);
      if(this.previousFrameClock===undefined)this.updatePurse(dt);
      if(s.crown && crownPhysics.reachesRider(s.crown,p))crownPhysics.recover(this,s.crown);
    }


  }
  const inNode = typeof module !== 'undefined' && !!module.exports;
  (inNode ? require('./monarch.js') : globalThis.attachClassicMonarch)(ClassicGame);
  (inNode ? require('./tutorial.js') : globalThis.attachClassicTutorial)(ClassicGame);
  (inNode ? require('./waves.js') : globalThis.attachClassicWaves)(ClassicGame);
  (inNode ? require('./fauna.js') : globalThis.attachClassicFauna)(ClassicGame);
  (inNode ? require('./combat.js') : globalThis.attachClassicCombat)(ClassicGame);
  globalThis.ClassicGame = ClassicGame;
  if (typeof module !== 'undefined' && module.exports) module.exports = ClassicGame;
})();
