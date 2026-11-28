const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright-core');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const Game=require(path.join(root,'game.js'));
const game=new Game('harvest-menu');
game.skipTutorial();game.state.people=[];game.state.coins=[];game.state.time=.2;
const field=game.site('farmField',game.center+35*40,1,1);
field.crop=11;
const template=game.save();
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE||path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)','Microsoft/Edge/Application/msedge.exe')});
  try{
    for(const issued of [1,2,3,4]){
      const page=await browser.newPage({offline:true}),errors=[];
      try{
        page.on('pageerror',e=>errors.push(String(e)));
        await page.addInitScript(()=>{
          const raf=requestAnimationFrame;
          window.requestAnimationFrame=fn=>fn.name==='frame'?0:raf.call(window,fn);
        });
        await page.goto(pathToFileURL(path.join(root,'index.html')).href);
        await page.evaluate(save=>localStorage.setItem('classic-study-save-v1',save),template);
        const open=async()=>{
          await page.reload();
          await page.evaluate(()=>{
            const read=ClassicGame.loadMenuSave;
            ClassicGame.loadMenuSave=function(raw){return window.testFarm=read.call(this,raw);};
          });
          await page.locator('#play').click();
        };
        await open();
        const before=await page.evaluate(({id,issued})=>{
          const g=window.testFarm;
          g.tendPlot(g.state.sites.find(b=>b.id===id));
          const coins=()=>g.state.coins.filter(c=>c.harvest===id);
          for(let f=0;coins().length<issued && f<20;f++)g.step(1/30,{});
          return coins().map(({id,x,y})=>({id,x,y}));
        },{id:field.id,issued});
        assert.equal(before.length,issued);
        await page.keyboard.press('Escape');
        await page.locator('#pauseReturn').click();
        const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('classic-study-save-v1')));
        assert.equal(saved.harvests?.length||0,0);
        await open();
        const restored=await page.evaluate(id=>window.testFarm.state.coins.filter(c=>c.harvest===id)
          .map(({id,x,y,vx,vy,lock,nobodyUntil})=>({id,x,y,vx,vy,locked:lock>0||nobodyUntil>0})),field.id);
        assert.deepEqual(restored,before.map(c=>({...c,vx:0,vy:0,locked:false})));
        const after=await page.evaluate(id=>{
          for(let i=0;i<120;i++)window.testFarm.step(1/30,{});
          return window.testFarm.state.coins.filter(c=>c.harvest===id).map(({id,x})=>({id,x}));
        },field.id);
        assert.deepEqual(after,before.map(({id,x})=>({id,x})));
        assert.deepEqual(errors,[]);
        console.log(JSON.stringify({issued,restored:after.length,checkedSeconds:4}));
      }finally{await page.close();}
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
