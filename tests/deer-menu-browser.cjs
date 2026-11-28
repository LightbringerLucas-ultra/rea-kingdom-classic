'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright-core');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const sha=v=>createHash('sha256').update(v).digest('hex');
(async()=>{
  const edge=path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)','Microsoft/Edge/Application/msedge.exe');
  const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE||(fs.existsSync(edge)?edge:undefined)});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:640,height:360}});
    const errors=[];page.on('pageerror',err=>errors.push(String(err)));
    await page.addInitScript(()=>{
      const raf=requestAnimationFrame;let callback,now=0,n=0;
      Date.now=()=>731615947;
      Object.defineProperty(performance,'now',{value:()=>now});
      window.requestAnimationFrame=fn=>{if(fn.name==='frame'){callback=fn;return 0;}return raf.call(window,fn);};
      window.advance=()=>{now=++n*1000/30;callback(now);};
    });
    await page.goto(pathToFileURL(path.join(root,'index.html')).href);
    async function observe(){
      await page.waitForFunction(()=>window.classicForest?.ready());
      await page.evaluate(()=>{
        const step=ClassicGame.prototype.step,read=ClassicGame.loadMenuSave;
        ClassicGame.prototype.step=function(...args){window.observed=this;return step.apply(this,args);};
        ClassicGame.loadMenuSave=function(...args){return window.observed=read.apply(this,args);};
        window.counts=()=>{const s=observed.state;return {deer:s.animals.filter(x=>x.kind==='deer'&&x.hp>0).length,
          rabbits:s.animals.filter(x=>x.kind==='rabbit'&&x.hp>0).length,nests:s.fauna.grass.filter(c=>c.tall).length};};
      });
    }
    await observe();
    await page.locator('#play').click();
    await page.evaluate(()=>{for(let i=0;i<314;i++)advance();});
    await page.keyboard.down('ArrowRight');
    await page.evaluate(()=>{for(let n=0;observed.state.intro.stage!=='ride';n++){if(n>2000)throw Error('opening');advance();}});
    await page.keyboard.up('ArrowRight');
    await page.evaluate(()=>{for(let i=0;i<1000;i++)advance();});
    const before=await page.evaluate(()=>counts());
    assert(before.deer>0 && before.rabbits>0 && before.nests>0);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#pauseReturn').innerText(),'保存并返回标题');
    await page.locator('#pauseReturn').click();
    const slot=await page.evaluate(()=>localStorage.getItem('classic-study-save-v1'));
    assert(slot);
    await page.reload();
    await observe();assert.equal(await page.evaluate(()=>navigator.onLine),false);
    assert.equal(await page.locator('#play').innerText(),'继续旅程');
    await page.locator('#play').click();
    const restored=await page.evaluate(()=>({counts:counts(),save:observed.save(),ages:observed.state.fauna.herds.map(h=>h.age)}));
    assert.deepEqual(restored.counts,{deer:0,rabbits:0,nests:0});assert(restored.ages.every(age=>age===0));
    const birth=await page.evaluate(()=>{
      let deer=null,rabbit=null;
      for(let frame=1;frame<=1300 && rabbit===null;frame++){
        advance();const s=observed.state;
        for(const a of s.animals){
          if(a.kind==='deer' && deer===null)deer={frame,forest:s.fauna.herds.find(h=>h.colony===a.source)?.key};
          if(a.kind==='rabbit' && rabbit===null)rabbit={frame,source:a.source};
        }
      }
      return {deer,rabbit};
    });
    assert(birth.deer?.forest && birth.deer.frame>=285 && birth.deer.frame<=316);
    assert(birth.rabbit?.frame>birth.deer.frame);
    assert.deepEqual(errors,[]);
    const result={seed:731615947,before,after:restored.counts,birth,herdAges:restored.ages,
      menuSlotSHA256:sha(slot),resumedSHA256:sha(restored.save),
      source:Object.fromEntries(['game.js','fauna.js','monarch.js','ui.js'].map(f=>[f,sha(fs.readFileSync(path.join(root,f)))]))};
    if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(result,null,2)+'\n');
    console.log('浏览器从新局出发，暂停保存、刷新、继续后重新补鹿产兔',JSON.stringify(result));
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
