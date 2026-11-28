'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||path.resolve(__dirname,'../rea-runtime/node_modules/rea-agents/node_modules/playwright-core'));
const root=path.resolve(process.argv[2]),out=process.argv[3]&&path.resolve(process.argv[3]);
const Game=require(path.join(root,'game.js'));
const g=new Game('offline-portal-control-check'),s=g.state;
g.skipTutorial();g.camp.level=6;
// Stage a completed entrance on a quiet road. The actual page still has to select and pay for it.
const origin=g.center+46*40,gate=g.site('teleporter',origin,1);
s.sites=s.sites.filter(b=>b===gate||b===g.camp||Math.abs(b.x-origin)>10*40);
s.player.x=origin;s.player.coins=8;s.people=[];s.enemies=[];s.waves=[];s.time=.25;
gate.cooldown=0;
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
  try{
    const context=await browser.newContext({offline:true,viewport:{width:1024,height:512},locale:'zh-CN'});
    const p=await context.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(save=>{
      localStorage.setItem('classic-study-save-v1',save);
      let cb,time=0;const regular=requestAnimationFrame;
      Object.defineProperty(performance,'now',{value:()=>time});
      window.requestAnimationFrame=fn=>fn.name==='frame'?(cb=fn,0):regular.call(window,fn);
      window.next=()=>cb(time+=1000/60);
    },g.save());
    await p.goto(pathToFileURL(path.join(root,'index.html')).href);
    await p.waitForFunction(()=>window.classicForest?.ready());
    await p.evaluate(()=>{
      const step=ClassicGame.prototype.step;
      ClassicGame.prototype.step=function(...args){step.apply(this,args);window.current=this;};
    });
    await p.locator('#play').click();
    await p.evaluate(()=>{for(let i=0;i<5;i++)next();});
    const before=await p.evaluate(()=>[current.state.player.x,current.state.player.coins,current.interaction()?.kind]);
    assert.equal(before[2],'travel');
    await p.keyboard.down('ArrowDown');
    await p.evaluate(()=>{
      for(let i=0;i<200&&!current.state.travel;i++)next();
      if(!current.state.travel)throw Error('The page did not open the portal');
    });
    await p.keyboard.up('ArrowDown');
    await p.evaluate(()=>next());
    await p.keyboard.down('ArrowRight');
    await p.evaluate(()=>{for(let i=0;i<72;i++)next();});
    await p.keyboard.up('ArrowRight');
    await p.evaluate(()=>{for(let i=0;i<48;i++)next();});
    const looking=await p.evaluate(()=>({x:current.state.travel.cursorX,king:current.state.player.x,
      coins:current.state.player.coins,prompt:document.querySelector('#action').textContent,
      visible:document.querySelector('#hud').classList.contains('travel')}));
    assert.equal(looking.king,before[0]);assert.equal(looking.coins,before[1]-1);
    assert(looking.x>before[0]+100);assert(looking.visible&&looking.prompt.includes('确认'));
    const live=()=>p.evaluate(()=>({x:current.state.travel?.cursorX??null,left:current.state.travel?.remaining??null,
      king:current.state.player.x,coins:current.state.player.coins,paused:!document.querySelector('#menu').hidden}));
    const opened=await live();
    await p.keyboard.press('Escape');
    const paused=await live();
    assert(paused.paused && paused.left!==null,'Menu must open without losing the cursor.');
    await p.keyboard.down('ArrowLeft');
    await p.evaluate(()=>{for(let i=0;i<120;i++)next();});
    await p.keyboard.up('ArrowLeft');
    assert.deepEqual(await live(),paused,'Menu freezes aim and expiration.');
    await p.keyboard.press('Escape');
    const back=await live();
    assert.deepEqual(back,opened,'Returning from menu must retain the same view and balance.');
    assert(looking.prompt.includes('暂停'));
    if(out)await p.screenshot({path:path.join(out,'传送选点.png')});
    await p.keyboard.down('ArrowDown');
    await p.evaluate(()=>next());
    await p.keyboard.up('ArrowDown');
    await p.evaluate(()=>{for(let i=0;i<6;i++)next();});
    const arrived=await p.evaluate(()=>({king:current.state.player.x,travel:!!current.state.travel,
      wallet:current.state.player.coins,hud:document.querySelector('#hud').classList.contains('travel')}));
    assert(!arrived.travel&&!arrived.hud);assert(Math.abs(arrived.king-looking.x)<.15);assert.equal(arrived.wallet,looking.coins);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({before,looking,paused,back,arrived}));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
