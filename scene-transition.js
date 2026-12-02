(() => {
  'use strict';

  // Width and clone origin from the west edge, in Unity world units.
  const sizes = {
    cliffWest: [20,4], cliffEast: [20,4], portal: [12,6], chest: [12,6],
    village: [20,10], mason: [12,6], archer: [16,8], builder: [16,8],
    clearing: [16,8], meadow: [20,8], player: [40,20], keep: [64,28], merchant: [4,2]
  };
  const f = Math.fround;
  function cloneSceneBlocks(random, blocks) {
    const kinds = blocks.map(block => typeof block === 'string' ? block : block.kind);
    const keepIndex = kinds.indexOf('keep');
    const worldLeft = -32 - kinds.slice(0, keepIndex).reduce((total,k) => total + sizes[k][0], 0);
    let left = worldLeft;
    const grassSlots = [], authoredGrass = [], villagers = [], scouts = [], fixedBlockers = [], placements = [];
    // At layout exit the original scene's two remaining template grasses own
    // slots 1 and 4. The five freed positions are reused in Mono's free-list order.
    const freeGrassSlots = [0,6,2,5,3];
    let grassRegistrations = 0;
    let player, introCameraX;
    const scanner = interval => random.range(0, f(interval));
    function villager(x,settler=false) {
      const skin = random.value();
      const hue = random.range(f(.08),f(.12)), brightness = random.range(f(.15),f(.25));
      villagers.push({x:Math.round(x * 32) / 32,settler,skin,hue,brightness,coinScan:scanner(1 / 1.5),enemyScan:scanner(1)});
    }
    function seed(x) {
      const i = grassRegistrations++, slot = i < freeGrassSlots.length ? freeGrassSlots[i] : 7 + i - freeGrassSlots.length;
      grassSlots[slot] = {x,y:1,spacing:.5,variant:random.integer(0,8)};
      authoredGrass.push(grassSlots[slot]);
    }
    for (const kind of kinds) {
      const [width, pivot] = sizes[kind], x = left + pivot;
      switch (kind) {
        case 'cliffWest':
        case 'cliffEast':
          fixedBlockers.push({left,right:left + width});
          scouts.push({x,phase:scanner(.5)});
          break;
        case 'portal':
          scouts.push({x,phase:scanner(.5)});
          break;
        case 'village':
          for (const offset of [.59,-.73]) villager(x + offset);
          break;
        case 'clearing': seed(x); break;
        case 'meadow': seed(x + 2); break;
        case 'player': {
          const firstScan = scanner(1), model = random.value() < .5 ? 1 : 2, skin = random.value();
          const flip = random.value() < .5 ? -1 : 1, sprite = random.integer(0,2);
          const visibilityRoll = random.value(), secondScan = scanner(.5);
          player = {model,skin,firstScan,secondScan,birdShrub:{flip,sprite,visibilityRoll}};
          introCameraX = x - 7;
          break;
        }
        case 'keep':
          seed(x + 4);
          seed(x - 6);
          random.integer(0,0); // Farmhouse has an empty sprite list.
          seed(x - 25);
          seed(x + 17);
          for (const offset of [2.67,2.04]) villager(x + offset,true);
          for (const offset of [26.5,25.87]) villager(x + offset);
          fixedBlockers.push({left:x - 2,right:x + 2});
          break;
      }
      placements.push({kind,x,state:random.words[0] | 0});
      left += width;
    }
    // ExpandGrass enumerates live slots in ascending order after both templates are removed.
    const grassSeeds = grassSlots.filter(Boolean);
    return {placements,grassSeeds,authoredGrass,villagers,scouts,player,introCameraX,fixedBlockers,
      worldBounds:{left:worldLeft,right:left}};
  }

  const overlaps = (a,b) => a.left < b.right && b.left < a.right;
  function setRegion(out,left,right) {
    // GAPS stores the rectangle relative to the rounded centre of its transform.
    const width = f(right - left), half = f(width / 2), center = f(left + half);
    out.left = f(center - half);
    out.right = f(out.left + width);
    return out;
  }
  function groupForestItems(items,keepItems=false) {
    const forests = [];
    let populationCount = 0;
    const center = item => item.x ?? f(item.left + f(f(item.right - item.left) / 2));
    const ordered = items.slice().sort((a,b) => center(a) - center(b));
    for (const item of ordered) {
      const region = forests.find(other => overlaps(other,item));
      if (!region) {
        const created = setRegion({populationIndex:populationCount}, f(item.left), f(item.right));
        if (keepItems) created.items = [item];
        setRegion(created,Math.min(created.left,f(item.left)),Math.max(created.right,f(item.right)));
        forests.push(created);
        populationCount++;
        continue;
      }
      if (keepItems) region.items.push(item);
      setRegion(region, Math.min(region.left,f(item.left)), Math.max(region.right,f(item.right)));
      let i = 0;
      while (i < forests.length) {
        const other = forests[i];
        if (other === region || !overlaps(other, region)) { i++; continue; }
        setRegion(region, Math.min(region.left,other.left), Math.max(region.right,other.right));
        if (keepItems) region.items.push(...other.items);
        forests.splice(i,1);
        i = 0;
      }
    }
    return {forests,populationCount};
  }

  function growGrass(random,grassSeeds,blockers,worldBounds) {
    const nodes = new Map(grassSeeds.map(seed => [seed.x,{...seed,stage:0}]));
    const grassBorn = [];
    function expand(node) {
      for (const sign of [-1,1]) {
        const direction = sign < 0 ? 'left' : 'right';
        if (node[direction]) continue;
        const x = node.x + sign * node.spacing;
        const probeLeft = x + .25 * node.spacing, probeRight = probeLeft + .5 * node.spacing;
        if (probeLeft <= worldBounds.left && probeRight >= worldBounds.right) continue;
        // Two Box2D polygons each contribute their 0.01-unit collision skin.
        if (blockers.some(b => probeLeft <= b.right + .02 && b.left <= probeRight + .02)) continue;
        let neighbor = nodes.get(x);
        if (!neighbor) {
          neighbor = {x,y:node.y,spacing:node.spacing,stage:0,variant:random.integer(0,8)};
          nodes.set(x,neighbor);
          grassBorn.push({x,variant:neighbor.variant});
        }
        node[direction] = neighbor;
        neighbor[sign < 0 ? 'right' : 'left'] = node;
        expand(neighbor);
      }
    }
    function raise(node) {
      const target = Math.min(7,node.stage + 1,1 + Math.min(node.left?.stage || 0,node.right?.stage || 0));
      if (node.stage === target) return;
      node.stage = target;
      if (node.left) raise(node.left);
      if (node.right) raise(node.right);
    }
    for (const {x} of grassSeeds) {
      const node = nodes.get(x);
      expand(node);
      raise(node);
    }
    const grass = Array.from(nodes.values(), ({x,variant,stage}) => ({x,variant,stage}));
    return {grassBorn,grass};
  }

  function initializeScene(random,{forests,populationCount,grassSeeds,fixedBlockers,worldBounds,introCameraX}) {
    const populationRolls = Array.from({length:populationCount}, () => random.value());
    const forestIntervals = populationRolls.map(roll => f(f(10 + roll) - .5));
    const {grassBorn,grass} = growGrass(random,grassSeeds,[...fixedBlockers,...forests],worldBounds);
    const deer = Array.from({length:2}, () => {
      const offset = random.range(-5,5);
      return {x:f(introCameraX + offset),offset,facing:offset > 0 ? -1 : 1,
        alertScan:random.range(0,.5),threatScan:random.range(0,f(1 / 3))};
    });
    return {populationRolls,forestIntervals,grassBorn,grass,deer};
  }
  // Counts of active components in each authored terrain block, in clone order.
  // Each gap between entries is a Grass.Start belonging to that block.
  // Player.Start disables its torch before the child fire placeholder can run.
  const blockStartup = {
    cliffWest:[{fixed:1}], cliffEast:[{fixed:1}], chest:[{fixed:1,tiles:3}],
    archer:[{fixed:2,fires:2,tiles:4}], builder:[{fixed:2,fires:2,tiles:4}],
    merchant:[{tiles:1}], mason:[{tiles:3}], portal:[{fixed:1,tiles:3}],
    village:[{fixed:3,tiles:5,fires:1}],
    player:[{fixed:1,foliage:1,birds:6,tiles:10}],
    keep:[{fixed:6},{fixed:1},{fixed:3},{fixed:1},{fixed:7,fires:1,tiles:16}],
    clearing:[{tiles:4,fixed:1},{}], meadow:[{tiles:5,fixed:1},{}]
  };
  const scatteredStartup = {
    Farmhouse0:{fixed:1},Tower0:{fixed:1},Wall0:{fixed:1},'Light Beam BG':{fixed:1},
    Roots:{fixed:1},Hill:{fixed:1},'Shrub Birds':{foliage:1,birds:6},Shrub:{foliage:1},
    WaterReed:{foliage:3},Moss:{foliage:1},'Shrub Big':{foliage:1},
    Tree:{foliage:4},TreeBG:{fixed:1,foliage:1},'Shrub Big BG':{fixed:1,foliage:1}
  };
  function startupDraws({fixed=0,tiles=0,fires=0,foliage=0,birds=0}){
    // Tiles choose a floor sprite and its visibility; Foliage chooses three colour
    // components. Each bird starts its own timer, then the shrub places it in 2D.
    return fixed + 2*tiles + fires + 3*foliage + 3*birds;
  }
  function initialGrassDelays(random,{blocks,authoredGrass,objects,forests,grassBorn,onBirds}){
    const delays=new Map();
    const advance=count=>{for(let i=0;i<count;i++)random.next();};
    function consume(group,index){
      if(!onBirds || !group.birds){advance(startupDraws(group));return;}
      const count=group.birds;
      advance(startupDraws(group)-3*count);
      const birds=[];
      for(let i=0;i<count;i++)birds.push([random.range(2,7),random.range(-.5,.5),random.range(1.1,1.5)]);
      onBirds(index,birds);
    }
    const start=x=>delays.set(x,f(15*random.value()));
    let seedIndex=0;
    for(const block of blocks){
      const groups=blockStartup[block.kind];
      for(let i=0;i<groups.length;i++){
        consume(groups[i],null);
        if(i+1<groups.length)start(authoredGrass[seedIndex++].x);
      }
    }
    let beforeExpansion=0;
    for(const object of objects){
      const components=scatteredStartup[object.prefab];
      if(components)consume(components,object.index);
    }
    for(const region of forests){
      for(const item of region.items){
        // Trees control the forest's extent. Other items near an edge start fading.
        if(item.prefab==='Tree')continue;
        const distance=f(Math.min(f(item.left-region.left),f(region.right-item.right))-item.padding);
        if(distance<1)beforeExpansion++;
      }
    }
    advance(beforeExpansion);
    for(const patch of grassBorn){
      random.next(); // The new patch's FixedTransform chooses its z offset first.
      start(patch.x);
    }
    return delays;
  }
  const api = {cloneSceneBlocks,groupForestItems,initializeScene,initialGrassDelays};
  globalThis.classicSceneTransition = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
