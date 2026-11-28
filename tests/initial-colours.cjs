const assert = require('node:assert/strict');
const path = require('node:path');
const Game=require('../game.js');
const {cases} = require('./original-initial-colours.json');
const project = path.resolve(process.argv[2] || path.join(__dirname,'..'));
const helperRoot = path.resolve(process.argv[3] || project);
const {MapRandom,generate} = require(path.join(project,'layout.js'));
const {compose} = require(path.join(project,'world.js'));
const {cloneSceneBlocks} = require(path.join(helperRoot,'scene-transition.js'));
const {rider,vagrant} = require(path.join(helperRoot,'initial-colours.js'));
const hex = rgb => '#' + rgb.map(v=>Math.round(255*v).toString(16).padStart(2,'0')).join('');
for (const c of cases) {
  const r = new MapRandom(c.seed);
  for(let i=0;i<129;i++) r.next();
  const clones = cloneSceneBlocks(r,compose(generate(r)));
  assert.deepEqual(c.cloak,c.banner);
  assert.deepEqual(rider(clones.player,c.banner),{gender:c.gender,skinColor:hex(c.skin),outfitColor:hex(c.cloak)});
  const g=new Game(c.seed),saved=Game.load(g.save());
  for(const game of [g,saved]){
    assert.equal(game.state.player.gender,c.gender);
    assert.equal(game.state.player.skinColor,hex(c.skin));
    const people=game.state.people.slice().sort((a,b)=>a.x-b.x);
    for(const [i,[x,skin,clothes]] of c.villagers.entries()){
      assert.equal((people[i].x-game.center)/40-4,x);
      assert.equal(people[i].skinColor,hex(skin));assert.equal(people[i].beggarColor,hex(clothes));
    }
  }
  const byX = clones.villagers.sort((a,b)=>a.x-b.x);
  for (const [i,[x,skin,clothes]] of c.villagers.entries()) {
    assert.equal(byX[i].x,x);
    assert.deepEqual(vagrant(byX[i]),{skinColor:hex(skin),beggarColor:hex(clothes)});
  }
}
console.log('Native rider and vagrant colour channels match for six riders and 96 initial vagrants.');
