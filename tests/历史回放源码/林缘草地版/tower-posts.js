/* GuardSlot centres on the four Classic tower prefabs, relative to the road. */
(() => {
  'use strict';
  const U=40;
  const slots=[[],[[-.375,.6875]],[[.03125,1.09375]],[[.1875,1.03125],[-.25,1.03125]],
    [[.1875,1.03125],[-.25,1.03125],[0,1.8125]]];
  function capacity(level){return slots[level]?.length??0;}
  function centre(tower,rank){
    const slot=slots[tower.level]?.[rank];
    return slot?{x:tower.x+slot[0]*tower.side*U,y:slot[1]*U}:null;
  }
  function canGuard(p){
    return p.role==='archer'&&!p.captured&&!p.knightId&&p.party==null;
  }
  function staff(state,retryOpen=false){
    const towers=state.sites.filter(b=>b.kind==='tower'&&(capacity(b.level)||b.guardPosts));
    if(!towers.length&&!state.people.some(p=>p.station))return;
    const owners=new Set(), vacancies=[];
    for(const tower of towers){
      const count=capacity(tower.level);
      if(!count){delete tower.guardPosts;delete tower.guardLevel;continue;}
      const old=tower.guardPosts;
      const newLevel=tower.guardLevel!==tower.level;
      // A save from before individual posts were recorded stored only the tower id.
      const legacy=old?[]:state.people.filter(p=>canGuard(p)&&p.station===tower.id);
      const current=newLevel||!old?Array(count).fill(null):old;
      for(let i=0;i<count;i++){
        const previous=current[i];
        const p=previous!=null?state.people.find(a=>a.id===previous):legacy[i];
        if(p&&canGuard(p)&&p.station===tower.id&&!owners.has(p.id)){
          current[i]=p.id;owners.add(p.id);
        }else{
          current[i]=null;
          if(newLevel||previous!=null||retryOpen)vacancies.push({tower,rank:i});
        }
      }
      tower.guardLevel=tower.level;tower.guardPosts=current;
    }
    for(const p of state.people)if(p.station&&!owners.has(p.id))p.station=null;
    if(!vacancies.length)return;
    const free=state.people.filter(p=>canGuard(p)&&!p.station);
    for(const {tower,rank} of vacancies){
      if(free.length<=1)break;
      const x=centre(tower,rank).x;
      let best=0;
      for(let i=1;i<free.length;i++)if(Math.abs(free[i].x-x)<Math.abs(free[best].x-x))best=i;
      const [p]=free.splice(best,1);
      tower.guardPosts[rank]=p.id;p.station=tower.id;p.goal=tower.x;delete p.fieldOrder;
    }
  }
  function position(state,archer){
    if(!archer.station||archer.captured)return null;
    const tower=state.sites.find(b=>b.id===archer.station&&b.kind==='tower');
    if(!tower||Math.abs(tower.x-archer.x)>=8)return null;
    if(tower.guardPosts)return centre(tower,tower.guardPosts.indexOf(archer.id));
    let rank=0;
    for(const p of state.people){
      if(p.id===archer.id)break;
      if(p.station===tower.id&&!p.captured)rank++;
    }
    return centre(tower,rank);
  }
  const api={capacity,position,staff};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  globalThis.classicTowerPosts=api;
})();
