const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright-core');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const Game=require(path.join(root,'game.js'));
const {beforeGateFalls}=require(path.join(root,'tests/western-menu.cjs'));
const model=beforeGateFalls(Game);
const nearId=model.near.id,farId=model.far.id;
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE||path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)','Microsoft/Edge/Application/msedge.exe')});
  try {
    for(const wait of [0,1,2,30]){
      const page=await browser.newPage({offline:true});
      const errors=[];page.on('pageerror',e=>errors.push(String(e)));
      await page.addInitScript(raw=>{
        localStorage.setItem('classic-study-save-v1',raw);
        let queued,now=0;
        Object.defineProperty(performance,'now',{value:()=>now});
        const original=window.requestAnimationFrame;
        window.requestAnimationFrame=f=>f.name==='frame'?(queued=f,0):original.call(window,f);
        window.advance=()=>queued(now+=1000/30);
      },model.previous);
      await page.goto(pathToFileURL(path.join(root,'index.html')).href);
      await page.evaluate(()=>{
        const step=ClassicGame.prototype.step;
        ClassicGame.prototype.step=function(...args){step.apply(this,args);window.observed=this;};
      });
      await page.locator('#play').click();
      await page.evaluate(id=>{
        for(let i=0;i<35;i++){advance();if(window.observed?.state.sites.find(p=>p.id===id)?.hp===0)return;}
        throw Error('西内门未倒');
      },nearId);
      await page.keyboard.press('Escape');
      const tick=()=>page.evaluate(()=>advance());
      for(let i=0;i<wait;i++)await tick();
      await page.locator('#pauseReturn').click();
      const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('classic-study-save-v1')));
      assert.equal(saved.menuChargingKnights?.length||0,wait<2?2:0);
      await page.locator('#play').click();
      const outcome=await page.evaluate(id=>{
        for(let i=0;i<2600;i++){
          // Keep the real menu, input and simulation loop. The map renderer
          // is disabled only for fast-forwarding the post-menu journey.
          if(i===0)KingdomArt.draw=()=>{};
          advance();
          const gate=window.observed.state.sites.find(x=>x.id===id);
          if(gate.hp<100)return gate.hp;
        }
        return window.observed.state.sites.find(x=>x.id===id).hp;
      },farId);
      assert.equal(outcome<100,wait<2);
      assert.deepEqual(errors,[]);
      console.log(JSON.stringify({framesInMenu:wait,explicitMenuCharges:saved.menuChargingKnights?.length||0,outerHp:outcome}));
      await page.close();
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
