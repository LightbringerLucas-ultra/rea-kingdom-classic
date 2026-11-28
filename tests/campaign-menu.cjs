'use strict';

// node tests/campaign-menu.cjs [game directory] [recording directory]
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const {gunzipSync}=require('node:zlib');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright-core');
const digest=data=>createHash('sha256').update(data).digest('hex');
const readJSON=file=>JSON.parse(fs.readFileSync(file,'utf8'));

function projectFrom(start){
  for(let dir=start;dir!==path.dirname(dir);dir=path.dirname(dir)){
    if(fs.existsSync(path.join(dir,'index.html')) && fs.existsSync(path.join(dir,'tests')))return dir;
  }
  throw Error('请传入游戏根目录和录像目录。');
}

function inside(base,relative){
  const file=path.resolve(base,relative),part=path.relative(base,file);
  assert(part && !path.isAbsolute(part) && part!=='..' && !part.startsWith('..'+path.sep),'归档路径超出目录 '+relative);
  return file;
}

function selectedModules(root,hashes){
  const tests=path.join(root,'tests'),indexFile=path.join(tests,'历史回放源码.json');
  const archived=fs.existsSync(indexFile)?readJSON(indexFile):{};
  return Object.entries(hashes).map(([name,expected])=>{
    const live=inside(root,name);
    if(fs.existsSync(live) && digest(fs.readFileSync(live))===expected)return {name,source:live,historical:false};
    assert(archived[expected],'缺少录像要求的旧文件 '+name+' '+expected);
    const source=inside(tests,archived[expected]);
    assert.equal(digest(fs.readFileSync(source)),expected,'历史文件内容错误 '+name);
    return {name,source,historical:true};
  });
}

function preparePage(root,temp,modules,hashes){
  // Preserve both browser script URLs and CommonJS relative imports.
  for(const file of fs.readdirSync(root,{withFileTypes:true})){
    const from=path.join(root,file.name),to=path.join(temp,file.name);
    if(file.isDirectory() && ['assets','vendor'].includes(file.name)){
      fs.cpSync(from,to,{recursive:true});
    }else if(file.isFile() && (file.name==='index.html' || /\.(css|js)$/.test(file.name))){
      fs.copyFileSync(from,to);
    }
  }
  for(const {name,source} of modules){
    const target=inside(temp,name);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.copyFileSync(source,target);
    assert.equal(digest(fs.readFileSync(target)),hashes[name],name);
  }
}

async function saveInBrowser(root,snapshot,exactSetup=false){
  const edge=path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)','Microsoft/Edge/Application/msedge.exe');
  const executablePath=process.env.BROWSER_EXECUTABLE||(process.platform==='win32'&&fs.existsSync(edge)?edge:undefined);
  const browser=await chromium.launch({headless:true,executablePath});
  try{
    const context=await browser.newContext({offline:true});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.addInitScript(()=>{
      // Keep the exact campaign step during the menu clicks. Let other frames render normally.
      const request=window.requestAnimationFrame;
      window.requestAnimationFrame=fn=>fn.name==='frame'?0:request.call(window,fn);
    });
    await page.goto(pathToFileURL(path.join(root,'index.html')).href);
    await page.evaluate(raw=>localStorage.setItem('classic-study-save-v1',raw),snapshot);
    async function resumeFromTitle(exact=false){
      await page.reload();
      assert.equal(await page.evaluate(()=>navigator.onLine),false);
      await page.evaluate(exact=>{
        const read=exact?ClassicGame.load:ClassicGame.loadMenuSave;
        ClassicGame.loadMenuSave=function(raw){
          const loaded=read.call(this,raw);window.menuCampaign=loaded;return loaded;
        };
      },exact);
      assert.equal(await page.locator('#play').innerText(),'继续旅程');
      await page.locator('#play').click();
    }
    await resumeFromTitle(exactSetup);
    if(exactSetup)assert.equal(await page.evaluate(()=>window.menuCampaign.save()),snapshot);
    await page.evaluate(()=>{
      const write=Storage.prototype.setItem;
      window.menuWrites=[];
      Storage.prototype.setItem=function(key,value){
        const result=write.call(this,key,value);
        if(this===localStorage && key==='classic-study-save-v1')window.menuWrites.push(value);
        return result;
      };
    });
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#pauseReturn').innerText(),'保存并返回标题');
    await page.locator('#pauseReturn').click();
    const {slot,writes}=await page.evaluate(()=>({
      slot:localStorage.getItem('classic-study-save-v1'),writes:window.menuWrites
    }));
    assert(slot && writes.length>0,'菜单未写入续档');
    assert.equal(writes.at(-1),slot,'最后一笔菜单写入和存档不同');
    await resumeFromTitle();
    const resumed=await page.evaluate(()=>window.menuCampaign.save());
    assert.deepEqual(errors,[]);
    return {slot,resumed};
  }finally{await browser.close();}
}

async function main(){
  const root=process.argv[2]?path.resolve(process.argv[2]):projectFrom(__dirname);
  const tests=path.join(root,'tests'),scriptLocation=path.relative(tests,__dirname);
  const inTestTree=!path.isAbsolute(scriptLocation)&&scriptLocation!=='..'&&!scriptLocation.startsWith('..'+path.sep);
  const recording=path.resolve(process.argv[3]||(inTestTree?__dirname:tests));
  const proof=readJSON(path.join(recording,'ordinary-victory.json'));
  const reference=readJSON(path.join(recording,'campaign-menu-result.json'));
  if(reference.schema===2)return require('./menu-ecology-campaign.cjs').run(root,recording,proof,reference);
  assert.deepEqual(reference.source,proof.sourceSHA256,'中途存档和胜局的源码版本不同');
  assert.equal(reference.seed,proof.seed);
  const data=fs.readFileSync(inside(recording,proof.input.file));
  assert.equal(digest(data),proof.input.sha256,'胜局按键指纹不符');
  assert.equal(digest(data),reference.inputSHA256,'中途存档的按键指纹不符');
  const pageSources={...proof.sourceSHA256,'ui.js':proof.endingScreen.uiSourceSHA256};
  const modules=selectedModules(root,pageSources);
  const changes=modules.filter(m=>m.historical).map(m=>m.name);
  const pageHash=pageSources['ui.js'];
  const temp=changes.length?fs.mkdtempSync(path.join(os.tmpdir(),'classic-menu-replay-')):null;
  try{
    if(temp)preparePage(root,temp,modules,pageSources);
    const gameRoot=temp||root,Game=require(path.join(gameRoot,'game.js'));
    console.log('玩法文件',modules.length,'归档替换',changes,'界面',pageHash);
    let game=new Game(proof.seed),steps=0,resume;
    for(const line of gunzipSync(data).toString('utf8').trim().split('\n')){
      const [bits,dt,frames]=JSON.parse(line);
      assert(Number.isInteger(bits)&&bits>=0&&bits<=15&&(bits&3)!==3);
      assert(Number.isFinite(dt)&&dt>0&&dt<=.2);
      assert(Number.isSafeInteger(frames)&&frames>0);
      const input={move:bits&1?-1:bits&2?1:0,run:!!(bits&4),pay:!!(bits&8)};
      for(let i=0;i<frames;i++){
        assert.equal(game.state.status,'playing','按键序列在结算后仍有输入');
        game.step(dt,input);steps++;
        if(steps===reference.resume.step){
          const snapshot=game.save(),{slot,resumed}=await saveInBrowser(gameRoot,snapshot),s=game.state;
          resume={step:steps,day:s.day,gates:s.destroyed,wallet:s.player.coins,continuousSHA256:digest(snapshot),
            menuSlotSHA256:digest(slot),resumedSHA256:digest(resumed)};
          assert.deepEqual(resume,reference.resume);
          game=Game.load(resumed);
          console.log('中途浏览器存读',JSON.stringify(resume));
        }
      }
    }
    assert(resume,'输入未经过指定的续档步');
    const s=game.state,end={steps,status:s.status,gates:s.destroyed,day:s.day,wallet:s.player.coins,
      crowned:s.player.crowned,saveSHA256:digest(game.save())};
    assert.equal(steps,proof.input.steps);
    assert.deepEqual(end,reference.end);
    assert.equal(end.status,'won');assert.equal(end.gates,4);assert.equal(end.crowned,true);
    console.log('续档后的结算',JSON.stringify(end));
  }finally{
    if(temp){
      assert.equal(path.dirname(temp),path.resolve(os.tmpdir()));
      assert(path.basename(temp).startsWith('classic-menu-replay-'));
      fs.rmSync(temp,{recursive:true,force:true});
    }
  }
}
module.exports={saveInBrowser,selectedModules,preparePage,inside};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
