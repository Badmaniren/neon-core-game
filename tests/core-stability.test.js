// Run with node --test. Only browser services are stubbed, physics runs in game.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function game(random = 0) {
  const element = {
    style: {}, classList: { add() {}, remove() {} },
    addEventListener() {}, getContext: () => ({})
  };
  const ctx = vm.createContext({
    document: { getElementById: () => element },
    navigator: {}, performance: { now: () => 0 },
    innerWidth: 800, innerHeight: 390, addEventListener() {},
    requestAnimationFrame() {}, random
  });
  ctx.window = ctx;
  vm.runInContext('Math.random = () => random', ctx);
  for (const file of ['world.js', 'game.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), ctx);
  }
  vm.runInContext(`
    sfx = new Proxy({}, { get: () => () => {} });
    render = () => {};
    Object.assign(window, { player, input, cam });
  `, ctx);
  ctx.WORLD.enemies = [];
  return ctx;
}

test('lethal shockwave stops the old frame before portal or further hits', () => {
  const { WORLD: w, player: p, input, loop } = game();
  p.hp = 1;
  p.x = w.portal.x;
  input.usePressed = true;
  const waves = w.shockwaves;
  for (let i = 0; i < 3; i++) waves.push({ x: p.x + 16, vx: 1, life: 1 });
  loop(16);
  assert.equal(w.shockwaves, waves);
  assert.ok(p.hp <= 0);
  loop(32);
  assert.equal(w.roomIndex, 1);
  assert.equal(p.hp, 100);
  assert.equal(w.shockwaves.length, 0);
});

test('enemy strike resets all player fields and queued actions at next frame', () => {
  const g = game();
  const { WORLD: w, player: p, input } = g;
  const initial = JSON.stringify(p);
  for (const relic of g.RELIC_POOL) relic.apply(p);
  p.relics.push('test');
  Object.assign(p, { hp: 1, souls: 10, comboStep: 2, atkTimer: .2, dashCd: .3,
    parryCd: .4, flipAngle: 1, isWallFlipping: true, stepPhase: 2, skidTimer: .1 });
  const enemy = g.createEnemyObj('warden', p.x, w.FLOOR_Y, 1);
  w.enemies.push({ ...enemy, state: 'windup', timer: 0 });
  g.updateWorldEntities(.016);
  assert.ok(p.hp <= 0);
  Object.assign(input, { jumpBuffer: .16, dashPressed: true, atkPressed: true, usePressed: true });
  g.loop(16);
  assert.equal(JSON.stringify(p), initial);
  assert.equal(g.cam.shake, 0);
  assert.equal(input.jumpBuffer, 0);
  assert.equal(input.dashPressed || input.atkPressed || input.usePressed, false);
});

test('chain lightning and melee award each victim once', () => {
  const g = game();
  const { player: p, WORLD: w } = g;
  Object.assign(p, { hp: 10, vampOnKill: 8, comboStep: 3, chainLightning: true });
  for (const x of [140, 160]) w.enemies.push(g.createEnemyObj('stalker', x, w.FLOOR_Y, 1, 1));
  g.executeWeaponImpact();
  g.applyAnatomyDamage(w.enemies[0], 10, 0, false, 'hammer');
  assert.equal(p.souls, 24);
  assert.equal(p.hp, 26);
  assert.equal(w.corpses.length, 4);
  assert.equal(w.enemies[1].wounds.length, 0);
});

test('lethal bleeding awards one kill and prevents a pending strike', () => {
  const g = game();
  const e = g.createEnemyObj('warden', 110, g.WORLD.FLOOR_Y, 1, .01);
  g.WORLD.enemies.push({ ...e, state: 'windup', timer: 0, gutsSpilled: true });
  g.update(.016);
  assert.equal(g.player.hp, 100);
  assert.equal(g.player.souls, 25);
  assert.equal(g.WORLD.enemies.length, 0);
});

test('portal clears transient objects, camera and actions but keeps run progress', () => {
  const g = game();
  const { WORLD: w, player: p, input } = g;
  Object.assign(p, { x: w.portal.x, souls: 35, hp: 70, dashCd: .5, weaponType: 'hammer' });
  g.cam.shake = 8;
  g.cam.x = 1300;
  input.usePressed = true;
  const effects = ['particles', 'bloodStains', 'corpses', 'droppedWeapons', 'lootOrbs',
    'shockwaves', 'lightningBolts', 'floatTexts'];
  for (const key of effects) w[key].push({ life: 1, x: 0, y: 0, vx: 0, vy: 0 });
  g.loop(16);
  g.loop(32);
  assert.equal(w.roomIndex, 2);
  for (const key of effects) assert.equal(w[key].length, 0, key);
  assert.deepEqual([p.souls, p.hp, p.weaponType], [35, 70, 'hammer']);
  assert.ok(g.cam.x < 200);
  assert.equal(p.dashCd + g.cam.shake, 0);
});

function jump(input) {
  input.jumpHeld = true;
  input.jumpBuffer = .16;
}

test('dash wins simultaneous jump and does not grab a ledge', () => {
  const { player: p, input, update } = game();
  Object.assign(p, { x: 256, y: 305, grounded: false, coyoteTimer: .1 });
  input.x = 1;
  jump(input);
  input.dashPressed = true;
  update(.016);
  assert.ok(p.dashTimer > 0);
  assert.equal(p.vy, 0);
  assert.equal(p.ledgeGrab, null);
});

test('grab requires intent and descent, releasing cannot immediately reattach', () => {
  const { WORLD: w, player: p, input, update } = game(.5);
  const wall = w.platforms[3];
  Object.assign(p, { x: wall.x - p.w, y: wall.y - 14, vy: 1, grounded: false });
  update(.016);
  assert.equal(p.ledgeGrab, null);
  input.x = 1;
  p.vy = -60;
  update(.016);
  assert.equal(p.ledgeGrab, null);
  p.vy = 1;
  update(.016);
  assert.ok(p.ledgeGrab);
  input.y = 1;
  update(.016);
  input.y = 0;
  for (let i = 0; i < 24; i++) {
    update(.016);
    assert.equal(p.ledgeGrab, null);
  }
});

for (const dt of [.033, 1 / 60, 1 / 120]) {
  test(`jump onto each tier, shrine and boss platforms at dt=${dt}`, () => {
    for (const random of [0, .5, .9]) {
      const g = game(random);
      const { WORLD: w, player: p, input } = g;
      for (const room of [1, 3]) {
        g.generateRoom(room, p);
        w.enemies = [];
        for (const target of w.platforms.filter(t => t.type === 'plat')) {
          const below = w.platforms.filter(t => t.y > target.y && t.x <= target.x &&
            t.x + t.w >= target.x + 50).sort((a, b) => a.y - b.y)[0];
          p.x = target.x + 10;
          p.y = below.y - p.h;
          p.vy = 0;
          g.update(dt);
          jump(input);
          for (let i = 0; i < 1 / dt; i++) {
            g.update(dt);
            if (p.grounded) break;
          }
          assert.equal(p.y + p.h, target.y, `room ${room}, x ${target.x}`);
        }
      }
    }
  });

  for (const dir of [-1, 1]) {
    test(`cross solid column from direction ${dir} at dt=${dt}`, () => {
      const { WORLD: w, player: p, input, update } = game(.5);
      const wall = w.platforms[3];
      p.x = dir === 1 ? wall.x - p.w : wall.x + wall.w;
      input.x = dir;
      for (let i = 0; i < 10; i++) update(dt);
      jump(input);
      for (let i = 0; i < 1 / dt && !p.ledgeGrab; i++) update(dt);
      assert.equal(p.ledgeGrab?.dir, dir);
      jump(input);
      update(dt);
      input.jumpHeld = false;
      for (let i = 0; i < 1 / dt; i++) update(dt);
      assert.ok(dir === 1 ? p.x > wall.x + wall.w : p.x + p.w < wall.x);
    });
  }
}

test('tap jump from a hang with a neutral stick lands on the column', () => {
  const { WORLD: w, player: p, input, update } = game(.5);
  const wall = w.platforms[3];
  Object.assign(p, { x: wall.x - p.w, y: wall.y - 14, vy: 1, grounded: false });
  input.x = 1;
  update(.016);
  assert.ok(p.ledgeGrab);
  input.x = 0;
  jump(input);
  update(.016);
  input.jumpHeld = false;
  for (let i = 0; i < 60; i++) update(.016);
  assert.equal(p.y + p.h, wall.y);
  assert.ok(p.grounded);
});

test('wall jump clears contact and moves away even with stick held toward wall', () => {
  const { WORLD: w, player: p, input, update } = game(.5);
  const wall = w.platforms[3];
  Object.assign(p, { x: wall.x - p.w, y: wall.y + 35, vy: 1, grounded: false });
  input.x = 1;
  update(.016);
  jump(input);
  for (let i = 0; i < 12; i++) update(.016);
  assert.ok(p.vx < 0 && p.vy < 0);
  assert.equal(p.wallDir, 0);
  assert.equal(p.ledgeGrab, null);
});

test('mixed layouts allow a continuous route to the portal without combat', () => {
  for (const dt of [.033, 1 / 60, 1 / 120]) {
    const g = game();
    const { WORLD: w, player: p, input } = g;
    vm.runInContext('let seed = 42; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647', g);
    for (const room of [1, 2, 3, 5, 8]) {
      g.enterRoom(room);
      w.enemies = [];
      input.x = 1;
      for (let i = 0; i < 30 / dt && p.x < w.portal.x; i++) {
        if (p.ledgeGrab || (p.wallDir && p.grounded)) jump(input);
        g.update(dt);
      }
      assert.ok(p.x >= w.portal.x, `room ${room}, dt ${dt}, stuck at x ${p.x}`);
      input.x = 0;
      for (let i = 0; i < 1 / dt; i++) g.update(dt);
      assert.ok(Math.hypot(p.x - w.portal.x, p.y + p.h - w.portal.y) < 85);
    }
  }
});
