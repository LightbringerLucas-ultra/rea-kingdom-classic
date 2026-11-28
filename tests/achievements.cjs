const assert=require('node:assert/strict'); const Game=require('../game.js');
const game=()=>{const g=new Game('achievements-test');g.skipTutorial();return g;}; const won=(g,title)=>g.state.history.earned.includes(title);
function on(g,day,event,n) {g.state.day=day;g.recordEvent(event,n);}
{
 const g=game();const s=g.state;for(let i=0;i<7;i++){const a=g.person('archer',g.center,1);a.role='citizen';}
 assert(!won(g,'首日八名弓手'));g.person('archer',g.center,1);assert(won(g,'首日八名弓手'));assert.equal(s.people.filter(p=>p.role==='archer').length,1);
}
{
 const g=game();on(g,1,'freeWall');on(g,2,'freeWall');assert(!won(g,'第二日的馈赠'));
 const h=game();on(h,2,'freeWall');assert(won(h,'第二日的馈赠'));on(h,3,'campfire');assert(won(h,'第三日点火'));
 const f=game();for(let i=0;i<9;i++)on(f,1,'deerKilled');on(f,4,'deerKilled');assert(won(f,'第四日猎鹿宴'));
 const j=game();for(let i=0;i<10;i++)on(j,3,'deerKilled');on(j,4,'deerKilled');assert(!won(j,'第四日猎鹿宴'));
}
{
 const g=game(); on(g,5,'day');assert(!won(g,'生存 5 天'));on(g,6,'day');assert(won(g,'生存 5 天'));assert(won(g,'五日未杀敌'));
 const h=game();const s=h.state;s.enemies=[];s.people=[];s.animals=[];s.sites=s.sites.filter(b=>b.kind==='camp');
 const boss={id:h.id(),kind:'breeder',hp:1,x:h.center+100};s.enemies.push(boss);h.launch(boss.x-4,18,boss,'arrow',1,null,true);for(let i=0;i<18;i++)h.shotTick(1/30);
 assert.equal(boss.hp,0);on(h,6,'day');assert(won(h,'五日未杀敌'));
 const j=game();on(j,2,'enemyKilled');on(j,6,'day');assert(!won(j,'五日未杀敌'));
 const f=game();on(f,6,'overflow');assert(won(f,'第六日前钱袋满溢'));const l=game();on(l,7,'overflow');assert(!won(l,'第六日前钱袋满溢'));
}
{
 const g=game();g.state.sites=g.state.sites.filter(x=>x.kind!=='forest');g.state.forestFoliage=[];g.state.day=7;
 const a=g.site('forest',g.center-(59+4)*40,1,-1), b=g.site('forest',g.center+(60+4)*40,1,1);g.updateGroveBounds();assert.equal(g.state.history.land,119);assert(!won(g,'第七日前开垦荒林'));
 b.x+=40;g.updateGroveBounds();assert.equal(g.state.history.land,120);assert(won(g,'第七日前开垦荒林'));
}
{
 const g=game();const s=g.state;s.people=[];s.coins=[];s.player.x=g.center;s.player.coins=2;s.player.dir=1;const v=g.person('vagrant',s.player.x+14,1);
 g.dropFromPurse();const tossed=s.coins.at(-1);
 for(let i=0;i<20 && v.role==='vagrant';i++){g.peopleTick(1/30);g.coinTick(1/30);}
 assert.equal(v.role,'citizen');assert(!tossed.hitGround);on(g,8,'day');assert(won(g,'第八日仍未抛币'));
 const h=game();h.state.coins=[];h.state.player.coins=1;h.dropFromPurse();h.state.player.x+=400;for(let i=0;i<45;i++)h.coinTick(1/30);on(h,8,'day');assert(!won(h,'第八日仍未抛币'));
}
{
 const g=game();on(g,8,'firstGallop');on(g,9,'firstGallop');assert(!won(g,'第九日后首次疾驰'));const h=game();on(h,10,'firstGallop');assert(won(h,'第九日后首次疾驰'));
 on(h,10,'portal');assert(won(h,'十日内反击'));const j=game();on(j,11,'portal');assert(!won(j,'十日内反击'));
 on(j,25,'victory');assert([25,30,35,40].every(n=>won(j,n+' 日内守住王冠')));const l=game();on(l,26,'victory');assert(!won(l,'25 日内守住王冠'));assert(won(l,'30 日内守住王冠'));on(l,101,'day');assert(won(l,'生存 100 天'));
}
console.log('PASS all 12 local achievement families: date thresholds, physical coin contact, forest extent, cumulative rosters, combat type, first flags, survival and victory milestones');
