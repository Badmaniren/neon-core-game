const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const game = require('./support/game.cjs');
const pilot = require('./support/pilot.cjs');

test('keyboard playthrough reaches room four via three altars and a boss', () => {
  const g = game();
  vm.runInContext(`
    // The first section is a solid column, independent of combat RNG.
    let seed = 50881;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    enterRoom(1);
  `, g);
  const { WORLD: world, player } = g;
  const think = pilot(g, (type, code) => g.fire(type, { code, key: code.at(-1) }));
  const cleared = [];
  let climbed = false, parried = false, boss;
  const fps = 30;
  for (let n = 0; n < 90 * fps && world.roomIndex < 4; n++) {
    if (n % 3 === 0) think();
    const room = world.roomIndex;
    g.loop((n + 1) * 1000 / fps);
    assert.ok(player.hp > 0, 'died in room ' + room);
    if (world.roomIndex !== room) {
      assert.equal(player.relics.length, room);
      cleared.push(room);
    }
    climbed ||= !!player.ledgeGrab;
    parried ||= world.enemies.some(e => e.state === 'stunned');
    if (world.roomIndex === 3) boss ||= world.enemies.find(e => e.type === 'boss');
  }
  assert.deepEqual(cleared, [1, 2, 3]);
  assert.ok(climbed, 'the pilot must clear the first column');
  assert.ok(parried, 'at least one enemy should be stunned by a parry');
  assert.ok(boss?.deathHandled);
  assert.ok(player.souls >= 120);
});
