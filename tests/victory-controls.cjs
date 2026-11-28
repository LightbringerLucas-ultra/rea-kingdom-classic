'use strict';

// Arguments may select a different game directory and its recorded campaign.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const zlib = require('node:zlib');

const args = process.argv.slice(2);
const checkOnly = args[0] === '--check-files';
if (checkOnly) args.shift();
const project = path.resolve(args[0] || path.join(__dirname, '..'));
const recording = args[1] ? path.resolve(args[1]) : __dirname;
const proof = JSON.parse(fs.readFileSync(path.join(recording, 'ordinary-victory.json'), 'utf8'));
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const testRoot = path.join(project, 'tests');
const indexPath = path.join(testRoot, '历史回放源码.json');
const archives = fs.existsSync(indexPath) ? JSON.parse(fs.readFileSync(indexPath, 'utf8')) : {};
const modules = [];
for (const [name, expected] of Object.entries(proof.sourceSHA256)) {
  const live = path.join(project, name);
  const current = fs.existsSync(live) && hash(fs.readFileSync(live)) === expected;
  let source = live;
  if (!current) {
    assert(archives[expected], `缺少录像使用的历史源码 ${name} (${expected})`);
    source = path.join(testRoot, archives[expected]);
    assert.equal(hash(fs.readFileSync(source)), expected, `历史源码与录制版本不符 ${name}`);
  }
  modules.push({name, source, current});
}
const compressed = fs.readFileSync(path.join(recording, proof.input.file));
assert.equal(hash(compressed), proof.input.sha256, '按键录像校验失败');
const historical = modules.some(module => !module.current);
console.log(`第 ${proof.end.day} 天录像，${historical ? '使用录制时的历史源码' : '使用当前游戏源码'}。`);
if (checkOnly) process.exit(0);

function replay(Game) {
  const game = new Game(proof.seed);
  const lines = zlib.gunzipSync(compressed).toString('utf8').trim().split('\n');
  const gateChecks = new Map();
  for (const gate of proof.gateOrder) {
    gateChecks.set(gate.steps - 1, {gate, before: true});
    gateChecks.set(gate.steps, {gate, before: false});
  }
  let steps = 0;
  for (const line of lines) {
    const [bits, seconds, repeats] = JSON.parse(line);
    assert(Number.isInteger(bits) && bits >= 0 && bits <= 15 && (bits & 3) !== 3);
    assert(Number.isFinite(seconds) && seconds > 0 && seconds <= .2);
    assert(Number.isSafeInteger(repeats) && repeats > 0);
    const move = bits & 1 ? -1 : bits & 2 ? 1 : 0;
    const controls = {move, run: Boolean(bits & 4), pay: Boolean(bits & 8)};
    for (let frame = 0; frame < repeats; frame++) {
      assert.equal(game.state.status, 'playing');
      game.step(seconds, controls);
      steps++;
      const check = gateChecks.get(steps);
      if (check) {
        const gate = game.state.sites.find(site => site.kind === 'portal' && !site.outerSpawner &&
          (site.x - game.center) / 40 === check.gate.offsetFromCamp);
        assert(gate, '未找到录像对应的传送门');
        assert.equal(gate.hp > 0, check.before, '传送门归零的时刻不同');
        if (!check.before) assert.equal(game.state.day, check.gate.day);
      }
      if (steps === proof.finalAttack.start.steps - 1) assert(!game.state.finalBattle);
      if (steps === proof.finalAttack.start.steps) assert(game.state.finalBattle);
    }
  }
  assert.equal(steps, proof.input.steps);
  assert.equal(game.state.status, 'won');
  assert.equal(game.state.destroyed, 4);
  assert.equal(game.state.player.crowned, true);
  assert.equal(game.raidIsAttacking(), false);
  assert.equal(hash(game.save()), proof.end.saveSHA256, '整局结算存档与原录制不同');
  console.log(`从第一天的 ${steps} 步普通输入重现四门胜利。第 ${game.state.day} 天，钱包 ${game.state.player.coins} 枚，王冠完好。`);
}

let directory = project;
try {
  if (historical) {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lion-campaign-'));
    for (const module of modules) {
      const destination = path.join(directory, module.name);
      fs.mkdirSync(path.dirname(destination), {recursive:true});
      fs.copyFileSync(module.source, destination);
    }
  }
  replay(require(path.join(directory, 'game.js')));
} finally {
  if (directory !== project) fs.rmSync(directory, {recursive:true, force:true});
}
