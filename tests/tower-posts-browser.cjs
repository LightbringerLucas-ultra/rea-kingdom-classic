'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright-core');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const expected=JSON.parse(fs.readFileSync(path.join(root,'tests/original-tower-posts.json'),'utf8'));
async function test(){
  const edge=path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)','Microsoft/Edge/Application/msedge.exe');
  const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE||(fs.existsSync(edge)?edge:undefined)});
  try{
    const ctx=await browser.newContext({offline:true,viewport:{width:1080,height:600}});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(pathToFileURL(path.join(root,'index.html')).href);
    await page.waitForFunction(()=>window.classicForest?.ready() && typeof window.localClassicActor==='function');
    const samples=await page.evaluate(()=>{
      const original=window.localClassicActor,out=[];
      let painted=new Map();
      window.localClassicActor=(context,role,x,y,actor,...args)=>{
        if(role==='archer')painted.set(actor.id,[x,y]);
        return original(context,role,x,y,actor,...args);
      };
      try{
        for(const side of [-1,1])for(const level of [1,2,3,4]){
          const g=new ClassicGame('tower-render-layout'),s=g.state;
          g.skipTutorial();s.people=[];s.animals=[];s.enemies=[];s.kingdomSafe=false;
          const tower={id:g.id(),kind:'tower',side,level,x:g.center+side*100,hp:10,maxHp:10};
          s.sites=[g.camp,tower];s.player.x=tower.x;
          const archers=Array.from({length:4},()=>g.person('archer',tower.x,side));
          g.plan();
          const canvas=document.createElement('canvas');
          canvas.style.cssText='width:1080px;height:600px';document.body.appendChild(canvas);
          function capture(state) {
            painted=new Map();KingdomArt.draw(canvas,state,1/30);
            const anchor=state.people.find(a=>a.id===archers[3].id);
            const reference=painted.get(anchor.id);
            return state.people.filter(a=>a.station===tower.id).map(a=>{
              const [x,y]=painted.get(a.id);
              return [x-reference[0]+anchor.x-tower.x,reference[1]-y];
            });
          }
          const before=capture(s);
          g.step(1/30); // Process the order; the slot is still unoccupied until the road mover arrives.
          const exact=ClassicGame.load(g.save()),menu=ClassicGame.loadMenuSave(g.saveForMenu());
          const exactRoad=capture(exact.state),restored=capture(menu.state);
          for(let frame=0;frame<120 && s.people.some(a=>a.station && !classicTowerPosts.position(s,a));frame++)g.step(1/30);
          const guards=capture(s);
          out.push({side,level,before,exactRoad,restored,guards});canvas.remove();
        }
      }finally{window.localClassicActor=original;}
      return out;
    });
    for(const {side,level,before,exactRoad,restored,guards} of samples){
      assert(before.every(([,dy])=>dy===0));assert(exactRoad.every(([,dy])=>dy===0));
      assert.deepEqual(restored,guards);
      const slots=expected.prefabSlots['Tower'+level];
      assert.equal(guards.length,Object.keys(slots).length);
      for(const [i,xy] of guards.entries()){
        const [dx,y]=slots['Guard Position '+(i+1)];
        assert(Math.abs(xy[0]-side*dx*40)<1e-9);
        assert(Math.abs(xy[1]-(y-.875)*40)<1e-9);
      }
    }
    assert.equal(samples.length,8);assert.deepEqual(errors,[]);
    assert.equal(samples.reduce((n,entry)=>n+entry.guards.length,0),14);
    if(process.argv[3]){
      const sha=name=>require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex');
      const modules=['game.js','combat.js','monarch.js','tower-posts.js','art.js','ui.js','index.html'];
      const sourceSHA256=Object.fromEntries(modules.map(k=>[k,sha(k)]));
      fs.writeFileSync(path.resolve(process.argv[3]),JSON.stringify({offline:true,worldUnitPixels:40,sourceSHA256,samples,errors},null,2)+'\n');
    }
    console.log('离线页面实绘 14 个箭塔岗点：在路上保存与精确恢复时仍画在地面，正常登塔和菜单续档首帧均画在原版岗点。');
  }finally{await browser.close();}
}
test().catch(e=>{console.error(e);process.exitCode=1;});
