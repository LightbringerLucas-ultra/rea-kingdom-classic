const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const Game=require('../game.js');
const towerPrefabs=require('./original-tower-posts.json').prefabSlots;
function expectedResident(resident,old){
  let x=resident.x;
  if(resident.role==='archer'&&resident.station&&!resident.captured&&!resident.knightId&&resident.party==null){
    const tower=old.sites.find(b=>b.kind==='tower'&&b.id===resident.station);
    if(tower&&Math.abs(x-tower.x)<8){
      const rank=tower.guardPosts?tower.guardPosts.indexOf(resident.id):
        old.people.filter(p=>p.station===tower.id&&!p.captured).findIndex(p=>p.id===resident.id);
      const post=towerPrefabs['Tower'+tower.level]?.['Guard Position '+(rank+1)];
      // Old releases placed the physical body at the tower centre but drew the bowman at the post.
      if(post)x=tower.x+tower.side*post[0]*40;
    }
  }
  return [resident.id,x,resident.role];
}
for(const [day,gates,wallet] of [[1,0,0],[16,2,23],[38,4,3]]){
  const text=zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'旧版存档','day-'+day+'.json.gz'))).toString('utf8');
  const original=JSON.parse(text),game=Game.load(text),s=game.state;
  assert.equal(s.day,day);assert.equal(s.destroyed,gates);assert.equal(s.player.coins,wallet);
  assert.deepEqual([s.time,s.player.x,s.player.crowned],[original.time,original.player.x,original.player.crowned]);
  assert.deepEqual(s.sites.map(b=>[b.id,b.kind,b.x,b.level,b.hp]),original.sites.map(b=>[b.id,b.kind,b.x,b.level,b.hp]));
  assert.deepEqual(s.people.map(a=>[a.id,a.x,a.role]),original.people.map(a=>expectedResident(a,original)));
  const second=Game.load(game.save());
  for(let frame=0;frame<300;frame++){
    const keys=frame<90?{move:1}:{};
    game.step(1/30,keys);second.step(1/30,keys);
  }
  assert.equal(game.save(),second.save());
}
console.log('通过：直接读取三份真实旧版学习存档，第 1、16、38 天的地图、居民和钱包均保留，再次保存后两次续玩一致。');

const currentSave=JSON.parse(new Game('damaged-save').saveForMenu());
const damagedSaves=[
  {...currentSave,blessing:undefined},
  {...currentSave,shots:[null]},
  {...currentSave,dayLength:0},
  {...currentSave,elapsed:undefined}
];
for(const damaged of damagedSaves){
  const text=JSON.stringify(damaged);
  assert.throws(()=>Game.load(text),/无法识别此存档/);
  assert.throws(()=>Game.loadMenuSave(text),/无法识别此存档/);
}
console.log('通过：缺少必要字段或含损坏条目的存档在启动游戏前被拒绝。');
