const assert = require('node:assert/strict');
const ClassicGame = require('../game.js');
const colors=p=>[p.skinColor,p.outfitColor,p.beggarColor];
const regular=new ClassicGame('原版角色外观');
const first=regular.state;
assert.match(first.player.skinColor,/^#[a-f0-9]{6}$/);
assert.match(first.player.outfitColor,/^#[a-f0-9]{6}$/);
const genders=new Set(),skins=new Set();
const saved=JSON.parse(JSON.stringify(first));
for(let i=0;i<64;i++){
  const old={...saved,seed:String(i),player:{...saved.player},people:saved.people.map(p=>({...p}))};
  delete old.player.gender;delete old.player.outfitColor;delete old.player.skinColor;
  for(const p of old.people){delete p.skinColor;delete p.outfitColor;delete p.beggarColor;}
  const a=ClassicGame.load(old).state,b=ClassicGame.load(old).state;
  assert.equal(a.rng,old.rng);assert.deepEqual(colors(a.player),colors(b.player));assert.equal(a.player.gender,b.player.gender);
  assert(a.people.every(p=>colors(p).every(c=>/^#[a-f0-9]{6}$/.test(c))));
  genders.add(a.player.gender);skins.add(a.player.skinColor);
}
assert.deepEqual(genders,new Set(['king','queen']));
assert(skins.size>45);
const v=regular.person('vagrant',regular.center,-1),skin=v.skinColor;
assert.notEqual(v.beggarColor,v.outfitColor);
v.role='archer';
const reloaded=ClassicGame.load(JSON.stringify(regular.state)).state;
assert.equal(reloaded.people.find(r=>r.id===v.id).skinColor,skin);
assert.deepEqual(reloaded.player,regular.state.player);
console.log('原版角色外观检查通过，两种君主、肤色、职业服色和存档兼容。');
