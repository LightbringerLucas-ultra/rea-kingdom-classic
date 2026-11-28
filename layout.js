/* Classic 1062187. Positions are ordering weights, not world coordinates.
   The authored widths of the mandatory blocks total 436, above the 400-unit
   minimum. Optional blocks are therefore never placed in this scene. */
(() => {
  'use strict';
  class MapRandom {
    constructor(seed) {
      this.words=[seed>>>0];
      for(let i=1;i<4;i++)this.words.push((Math.imul(this.words[i-1],1812433253)+1)>>>0);
    }
    next(){
      const [a,b,c,d]=this.words;
      const t=a^(a<<11);
      const w=(d^(d>>>19)^t^(t>>>8))>>>0;
      this.words[0]=b;this.words[1]=c;this.words[2]=d;this.words[3]=w;
      return w;
    }
    value(){return Math.fround((this.next()&0x7fffff)/0x7fffff);}
    integer(min,max){return min===max?min:min+this.next()%(max-min);}
    range(min,max){return Math.fround(max+(min-max)*this.value());}
  }
  // Filtered in the same registration order as the enabled, required scene blocks.
  // Both shrines draw from a common two-place pool and each has capacity one.
  const blocks=[
    ['StartingArea','keep',1,'either',0,0],['Chest','chests',2,'either',.2,.8,true],
    ['CliffRight','cliffEast',1,'east',1,1],['Statue Worker','builder',1,'either',.2,.8],
    ['BeggarCamp','villages',6,'balanced',.1,.85,true],['PlayerSpawn','player',1,'west',.01,.01],
    ['Statue Archer','archer',1,'either',.2,.8],['Merchant Spawner','merchant',1,'either',.51,.51],
    ['CliffLeft','cliffWest',1,'west',1,1],['Mason Shrine','mason',1,'either',.3,.5],
    ['TrollSpawn','portals',4,'balanced',.45,.85,true],['Meadow','meadow',1,'either',.02,1],
    ['Clearing','clearings',2,'balanced',.2,.6,true]
  ];
  function generate(random,onAdd){
    const placements=blocks.map(()=>[]);
    const map={};
    for(;;){
      const candidates=[];
      for(let i=0;i<blocks.length;i++)if(placements[i].length<blocks[i][2])candidates.push(i);
      if(!candidates.length)break;
      const index=candidates[random.integer(0,candidates.length)];
      const [name,key,limit,side,min,max,spread]=blocks[index],prior=placements[index];
      let sign=1;
      if(side==='west')sign=-1;
      if(side==='either' || side==='balanced'){
        const balance=side==='balanced'?prior.reduce((sum,x)=>sum+Math.sign(x),0):0;
        sign=balance? -Math.sign(balance) : random.value()<.5?-1:1;
      }
      const draw=()=>sign*random.range(Math.fround(min),Math.fround(max));
      let rank=draw();
      if(spread && prior.length){
        let best=-Infinity;
        for(let i=0;i<10;i++){
          const candidate=draw();
          const distance=Math.min(...prior.map(old=>Math.abs(Math.fround(old-candidate))));
          if(distance>best){rank=candidate;best=distance;}
        }
      }
      prior.push(rank);
      if(limit===1)map[key]=rank*100;
      else (map[key]??=[]).push(rank*100);
      if(onAdd)onAdd(name,rank,random.words[0]|0);
    }
    return map;
  }
  function sceneLayout(seed,hash){
    const number=Number(seed);
    const numeric=/^-?\d+$/.test(String(seed)) && Number.isSafeInteger(number) && number>=-2147483648 && number<=2147483647;
    const random=new MapRandom(numeric?number:hash);
    // Scene initialization draws before LevelLayout.Generate. This offset is
    // measured at Level.Generate entry in new games, before the first block.
    for(let i=0;i<129;i++)random.next();
    return {map:generate(random),random};
  }
  function fromSeed(seed,hash){return sceneLayout(seed,hash).map;}
  const api={MapRandom,generate,fromSeed,sceneLayout};
  globalThis.classicMapLayout=api;
  if(typeof module!=='undefined' && module.exports)module.exports=api;
})();
