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

test('unupgraded keyboard runs can clear the first three rooms without opening an altar', () => {
  for (const seed of [97009,3298306,5820540]) {
    const g=game();
    vm.runInContext(`
      let seed = ${seed};
      Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      enterRoom(1);
    `,g);
    const {WORLD:w,player:p}=g;
    const think=pilot(g,(type,code)=>g.fire(type,{code,key:code.at(-1)}),{takeRelics:false});
    const cleared=[];
    for (let n=0;n<2700 && w.roomIndex<4;n++) {
      if (n%3===0) think();
      const room=w.roomIndex, shrine=w.shrine, enemies=w.enemies;
      g.loop((n+1)*1000/30);
      assert.ok(p.hp>0,'seed '+seed+', room '+room);
      if (w.roomIndex!==room) {
        assert.equal(shrine.used,false);
        assert.equal(enemies.length,0);
        cleared.push(room);
      }
    }
    assert.deepEqual(cleared,[1,2,3],'seed '+seed);
    assert.equal(w.roomIndex,4);
    assert.equal(p.relics.length,0);
    assert.equal(p.weaponType,'greatsword');
    assert.equal(p.maxHp,100);
    assert.equal(p.dmg,28);
    assert.ok(p.souls>=120);
  }
});
