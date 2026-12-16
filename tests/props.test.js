const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('./support/game.cjs');

test('a chain swings only on contact, stays connected and settles back to sleep', () => {
  const g = game();
  const { WORLD:w, player:p, Physics } = g;
  w.chains = [];
  const cx = p.x + p.w/2;
  g.createHangingChain(cx+31, p.y-32, 9);
  g.createHangingChain(cx-31, p.y-32, 9);
  g.executeWeaponImpact();
  const [chain, behind] = w.chains;
  assert.ok(chain.awake);
  assert.ok(!behind.awake);
  let peak = 0;
  for (let frame=0; frame<1200; frame++) {
    g.advanceChain(chain,Physics.STEP,cx,0);
    peak = Math.max(peak, chain.nodes.at(-1).x-chain.anchorX);
    for(let i=1; i<chain.nodes.length; i++) {
      const a = chain.nodes[i-1], b = chain.nodes[i];
      assert.ok(Math.abs(Math.hypot(a.x-b.x, a.y-b.y) - 12) < 1e-6);
    }
  }
  assert.ok(peak > 8);
  assert.ok(!chain.awake);
  assert.equal(chain.nodes.at(-1).x, chain.anchorX);
});

test('an attracted orb falls again when the player moves away', () => {
  const g = game();
  const { WORLD:w, Physics } = g;
  const orb = { x:120, y:w.FLOOR_Y-6, grounded:true, vx:0, vy:0, type:'hp', val:20 };
  w.lootOrbs.push(orb);
  for (let i=0; i<8; i++) g.updateProps(Physics.STEP,120,354);
  const lifted = orb.y;
  assert.ok(lifted < w.FLOOR_Y-18);
  for (let i=0; i<100; i++) g.updateProps(Physics.STEP,340,354);
  assert.ok(orb.y > lifted && orb.grounded);
});

test('a disarmed enemy leaves no permanent weapon after death', () => {
  const g = game();
  const { WORLD:w } = g;
  const first = g.createEnemyObj('warden', 160, w.FLOOR_Y, 1);
  const second = g.createEnemyObj('stalker', 198, w.FLOOR_Y, 1);
  for (const e of [first,second]) {
    e.disarmed = true;
    e.weapon = {ownerType:e.type};
    w.enemies.push(e);
    w.droppedWeapons.push(e.weapon);
  }
  g.finishEnemy(first, 0, 'hammer');
  g.finishEnemy(first, 0, 'hammer');
  assert.equal(w.droppedWeapons.length, 1);
  assert.equal(w.droppedWeapons[0], second.weapon);
});
