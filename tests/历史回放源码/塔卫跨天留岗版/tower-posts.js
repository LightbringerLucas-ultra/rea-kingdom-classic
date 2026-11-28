/* GuardSlot centres on the four Classic tower prefabs, relative to the road. */
(() => {
  'use strict';
  const U=40;
  const slots=[[],[[-.375,.6875]],[[.03125,1.09375]],[[.1875,1.03125],[-.25,1.03125]],
    [[.1875,1.03125],[-.25,1.03125],[0,1.8125]]];
  function capacity(level){return slots[level]?.length??0;}
  function position(state,archer){
    if(!archer.station||archer.captured)return null;
    const tower=state.sites.find(b=>b.id===archer.station&&b.kind==='tower');
    if(!tower||Math.abs(tower.x-archer.x)>=8)return null;
    let rank=0;
    for(const p of state.people){
      if(p.id===archer.id)break;
      if(p.station===tower.id&&!p.captured)rank++;
    }
    const slot=slots[tower.level]?.[rank];
    return slot?{x:tower.x+slot[0]*tower.side*U,y:slot[1]*U}:null;
  }
  const api={capacity,position};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  globalThis.classicTowerPosts=api;
})();
