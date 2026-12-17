const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('./support/game.cjs');

const column = { type: 'wall', x: 240, y: 200, w: 48, h: 150 };
const floor = { type: 'floor', x: 0, y: 350, w: 640, h: 90 };
const ledge = { type: 'plat', x: 40, y: 250, w: 180, h: 22 };

test('one second of jump, run and dash gives the same result from 20 to 144 Hz', () => {
  function trace(hz) {
    const { WORLD, player, input, loop } = game();
    WORLD.platforms = WORLD.platforms.slice(0, 3);
    Object.assign(input, { jumpHeld: true, jumpBuffer: .16, x: 1 });
    let peak = 0;
    for (let frame = 1; frame <= hz; frame++) {
      loop(1000 * frame / hz);
      peak = Math.max(peak, WORLD.FLOOR_Y - player.y - player.h);
    }
    assert.ok(peak > 110 && peak < 112, 'full jump must clear a platform with margin');
    const run = player.x;
    input.dashPressed = true;
    for (let frame = 1; frame <= hz / 2; frame++) loop(1000 + 1000 * frame / hz);
    return [run, player.x, player.vx, player.dashCd];
  }
  const baseline = trace(120);
  for (const hz of [20, 30, 60, 90, 144]) assert.deepEqual(trace(hz), baseline, String(hz));
});

test('long stalls have a bounded catch-up, roll brakes within its original range', () => {
  const { player: p, input, loop } = game();
  input.dashPressed = true;
  loop(5000);
  assert.ok(p.dashTimer > 0 && p.x - 110 <= 69);
  loop(5100);
  loop(5200);
  assert.ok(p.vx > 0 && p.vx < 300, 'still braking at 300 ms');
  loop(5300);
  loop(5400);
  assert.ok(p.x - 110 < 160);
  assert.equal(p.vx, 0);
});

test('swept solids stop thin-wall tunnelling, including from the right and below', () => {
  const { Physics } = game();
  const body = { x: 130, y: 240, w: 32, h: 64 };
  assert.equal(Physics.moveX(body, 400, [column]), 1);
  assert.equal(body.x, 208);
  body.x = 384;
  assert.equal(Physics.moveX(body, -400, [column]), -1);
  assert.equal(body.x, 288);
  Object.assign(body, { x: 250, y: 370, vy: -800 });
  assert.equal(Physics.moveY(body, -200, [column]), null);
  assert.equal(body.y, 350);
  assert.equal(body.vy, 0);
  Object.assign(body, { x: 250, y: 136 });
  assert.equal(Physics.moveX(body, -40, [column]), 0);
});

test('one-way contacts choose nearest crossing, never warp to a missed surface', () => {
  const { Physics } = game();
  const body = { x: 75, y: 100, w: 32, h: 64 };
  assert.equal(Physics.moveY(body, 300, [floor, ledge]), ledge);
  assert.equal(body.y, 186);
  assert.equal(Physics.moveY(body, 1, [floor, ledge], true), null);
  assert.equal(Physics.moveY(body, 1, [floor, ledge]), null);
  assert.equal(Physics.moveY(body, 200, [ledge, floor]), floor);
  assert.equal(Physics.moveY(body, -200, [ledge, floor]), null);
  assert.equal(body.y, 86);
});

test('tap down falls through exactly one level, even after release next tick', () => {
  const { WORLD, player, input, update, Physics } = game();
  const upper = WORLD.platforms[4];
  Object.assign(player, { x: upper.x + 10, y: upper.y - player.h });
  update(Physics.STEP);
  input.y = 1;
  update(Physics.STEP);
  input.y = 0;
  assert.equal(player.coyoteTimer, 0);
  for (let i = 0; i < 65; i++) update(Physics.STEP);
  assert.equal(player.y + player.h, WORLD.platforms[3].y);
});

test('coyote jump and buffered landing jump each fire once', () => {
  const { WORLD, player, input, update, Physics } = game();
  const surface = WORLD.platforms[3];
  Object.assign(player, { x: surface.x - player.w + 1, y: surface.y - player.h });
  update(Physics.STEP);
  player.vx = -100;
  input.x = -1;
  for (let i = 0; i < 8; i++) update(Physics.STEP);
  assert.ok(!player.grounded && player.coyoteTimer > 0);
  input.jumpBuffer = .16;
  update(Physics.STEP);
  assert.equal(player.vy, -Physics.JUMP_SPEED);
  assert.equal(player.coyoteTimer + input.jumpBuffer, 0);
  Object.assign(player, { y: WORLD.FLOOR_Y - player.h - 3, vy: 300, vx: 0 });
  input.jumpBuffer = .16;
  for (let i = 0; i < 4; i++) update(Physics.STEP);
  assert.ok(player.vy < -400);
  assert.equal(player.coyoteTimer + input.jumpBuffer, 0);
});

test('clear diagonals over a solid column are visible from either side', () => {
  const { Physics } = game();
  assert.ok(Physics.visible(0, 300, 340, 120, [column]));
  assert.ok(Physics.visible(340, 120, 0, 300, [column]));
  assert.ok(!Physics.visible(0, 300, 340, 250, [column]));
  assert.ok(!Physics.visible(268, 100, 268, 300, [column]));
});

test('500 generated layouts reserve spawn, altar, exit and valid tier spacing', () => {
  const { WORLD: w, generateRoom, player, Physics } = game();
  let seed = 113;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 1; i <= 500; i++) {
    generateRoom(1 + i % 30, player, random);
    assert.ok(w.enemies.length > 0);
    for (const p of w.platforms.slice(3)) {
      assert.ok(p.x > player.x + player.w);
      assert.ok(p.x + p.w < w.portal.x - 40);
      if (p.type === 'wall') {
        assert.ok(Math.abs(w.shrine.x - p.x - p.w / 2) > 120);
        assert.ok(p.h <= Physics.STEP_HEIGHT + player.h - 14);
      } else {
        assert.ok(w.platforms.some(below => below.y > p.y && below.y - p.y <= Physics.STEP_HEIGHT &&
          Math.min(below.x + below.w, p.x + p.w) - Math.max(below.x, p.x) >= player.w));
      }
    }
    for (const e of w.enemies) {
      assert.ok(e.x + e.w < w.portal.x);
      assert.ok(!w.platforms.some(p => p.type === 'wall' && p.x < e.x + e.w && p.x + p.w > e.x));
      assert.ok(w.platforms.some(p => p.y === e.y + e.h &&
        p.x <= e.x && p.x + p.w >= e.x + e.w), 'a flipped spawn must still have a support');
    }
    for (const t of w.torches) {
      assert.ok(!w.platforms.some(p => p.type === 'wall' && t.x > p.x - 15 && t.x < p.x + p.w + 15));
    }
  }
});

test('tap, deliberate touch press and full hold give increasing, bounded jumps', () => {
  const heights = [];
  for (const held of [0, 5, 10, 16, 24, 46]) {
    const { WORLD: w, input, update, player: p, Physics } = game();
    w.platforms.length = 3;
    input.jumpBuffer = .16;
    let peak = 0;
    for (let i=0; i<120; i++) {
      input.jumpHeld = i < held;
      update(Physics.STEP);
      peak = Math.max(peak, w.FLOOR_Y - p.y - p.h);
    }
    assert.ok(p.grounded);
    assert.ok(!heights.length || heights.at(-1) < peak);
    heights.push(peak);
  }
  assert.ok(heights[0] < 75 && heights[2] < 100);
  assert.ok(heights[3] > 100 && heights[5] < 112);
});

test('a 133 ms press climbs both tiers and catches a column from either side', () => {
  function press(g) {
    g.input.jumpBuffer = .16;
    for (let i=0; i<100; i++) {
      g.input.jumpHeld = i < 16;
      g.update(g.Physics.STEP);
      if (g.player.grounded || g.player.ledgeGrab) break;
    }
  }
  const g = game();
  const first = g.WORLD.platforms[3];
  const second = g.WORLD.platforms[4];
  g.player.x = second.x + 8;
  press(g);
  assert.equal(g.player.y + g.player.h, first.y);
  press(g);
  assert.equal(g.player.y + g.player.h, second.y);
  for (const dir of [-1, 1]) {
    const c = game(.5);
    const wall = c.WORLD.platforms[3];
    c.player.x = dir === 1 ? wall.x - c.player.w : wall.x + wall.w;
    c.input.x = dir;
    press(c);
    assert.equal(c.player.ledgeGrab?.dir, dir);
    press(c);
    assert.ok(c.player.grounded && !c.player.ledgeGrab);
    assert.ok(dir === 1 ? c.player.x > wall.x + wall.w : c.player.x + c.player.w < wall.x);
  }
});

test('the camera shows the landing zone throughout a fall from the highest tier', () => {
  for (const move of ['fall', 'dash', 'plunge']) {
    const { player:p, cam, WORLD:w, input, update, Physics } = game();
    const tier = w.platforms[4];
    p.x = tier.x + 20;
    p.y = tier.y - p.h;
    for (let i=0; i<120; i++) update(Physics.STEP);
    Object.assign(input, { jumpHeld:true, jumpBuffer:.16 });
    for (let i=0; i<220; i++) {
      if (i === 38 && move === 'dash') input.dashPressed = true;
      if (i === 52) {
        input.y = 1;
        if (move === 'plunge') input.atkPressed = true;
      }
      update(Physics.STEP);
      assert.ok(p.y - cam.y > 80 && p.y + p.h - cam.y <= 350, move);
    }
    assert.equal(p.y + p.h, w.FLOOR_Y);
  }
});
