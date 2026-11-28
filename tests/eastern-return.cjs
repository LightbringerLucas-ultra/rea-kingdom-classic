const assert=require('node:assert/strict');
const data=require('./original-eastern-return.json');
const west=require('./original-western-relief.json');
const parse=line=>Object.fromEntries(line.split('|').filter(part=>part.includes('=')).map(part=>{
  const split=part.indexOf('=');
  return [part.slice(0,split),part.slice(split+1)];
}));
const twoEast=[[106,76],[166,100]];
for(const menu of Object.values(data.menus)){
assert.deepEqual(menu.parent.portals,[[-198,1],...twoEast]);
assert.deepEqual(menu.portals,twoEast);
const menuLines=menu.events.map(([,line])=>line);
assert.ok(menuLines.some(line=>line.includes('event=GateFell') && parse(line).x==='-198.000' && parse(line).hp==='0'));
const pause=menuLines.find(line=>parse(line).event==='normal-pause-input');
const submit=menuLines.find(line=>line.startsWith('submit|') && line.endsWith('save=True'));
assert.equal(Number(submit.split('|')[1])-Number(parse(pause).frame),30);
assert.ok(menuLines.some(line=>line.startsWith('native-save|') && line.includes('Menu.OnButtonSaveAndQuit')));
}
for(const [tag,run] of Object.entries(data.attempts)){
  assert.deepEqual(run.ancestry.portals,twoEast);
  const candidate=run.ancestry;
  assert.equal(run.originalSaveVerifiedUnchanged,true,tag);
  if(data.menus[candidate.parent])assert.equal(candidate.sha256,data.menus[candidate.parent].slotSHA256,tag);
  else if(candidate.parent==='lastthirtyseven')assert.equal(candidate.sha256,west.saves[candidate.filename],tag);
  else{
    const parent=data.attempts[candidate.parent].continuedFrom[candidate.filename];
    assert.equal(parent.sha256,candidate.sha256,tag);
    assert.deepEqual(parent.portals,candidate.portals,tag);
    assert.ok(parent.created[1].includes(candidate.filename),tag);
  }
  assert.equal(parse(run.first[1]).regularGates,'2',tag);
  for(const action of run.orders){
    assert.ok(Number(parse(action.order[1]).x)>0);
    assert.equal(parse(action.purchase[1]).item,'Border(Clone)');
    assert.equal(parse(action.purchase[1]).scaled,parse(action.order[1]).scaled);
    const funds=action.purse.map(([,balance])=>balance);
    assert.equal(funds.slice(1).filter((balance,i)=>funds[i]-balance===1).length,4);
  }
  for(const [x,rows] of Object.entries(run.hits)){
    const head=twoEast.find(([coordinate])=>coordinate===Number(x));
    assert.ok(head);
    assert.deepEqual(rows.map(hit=>hit[3]),rows.map((_,i)=>head[1]-1-i));
  }
  for(const [x,checkpoint] of Object.entries(run.verifiedDisk)){
    const saved=checkpoint.hp??Number(checkpoint.filename.match(/-hp-(\d+)-/)[1]);
    if(saved>0)assert.equal(checkpoint.portals.find(([coordinate])=>coordinate===Number(x))[1],saved);
    else assert.ok(!checkpoint.portals.some(([coordinate])=>coordinate===Number(x)));
    assert.ok(run.hits[Number(x).toFixed(3)].some(row=>row[3]===saved));
  }
  for(const [,line] of run.falls){
    const collapse=parse(line);
    assert.equal(run.hits[collapse.x].at(-1)[3],0);
  }
  console.log(tag,'东盾',run.shields.length,'东旗',run.orders.length,'逐箭末次耐久',Object.fromEntries(Object.entries(run.hits).map(([x,v])=>[x,v.at(-1)[3]])));
}
const baseline=data.attempts.outerretreat, ordinary=data.attempts.menuafterfall, accompanied=data.attempts.dawnescort;
assert.equal(baseline.hits['106.000'].at(-1)[3],70);
assert.deepEqual(ordinary.orders[0].purse.map(([,n])=>n),[8,7,6,5,4]);
assert.equal(ordinary.hits['106.000'].at(-1)[3],72);
assert.equal(accompanied.ancestry.parent,'menuafterfall');
assert.equal(accompanied.hits['106.000'].at(-1)[3],68);
assert.deepEqual(accompanied.verifiedDisk[106].portals,[[106,68],[166,100]]);
