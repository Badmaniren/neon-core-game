const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('./support/game.cjs');

test('boss gauge, final enemy cue and gate message follow the active room', () => {
  const g = game();
  const byId = g.document.getElementById;
  g.enterRoom(3);
  const boss = g.WORLD.enemies[0];
  boss.hp = boss.maxHp / 2;
  g.updateHUD();
  assert.equal(byId('boss').hidden, false);
  assert.equal(byId('boss-hp').style.transform, 'scaleX(0.5)');
  assert.match(byId('room-status').textContent, /→/);
  g.cam.x = 450;
  boss.x = 280;
  g.updateHUD();
  assert.match(byId('room-status').textContent, /←/);
  g.WORLD.enemies = [];
  g.updateHUD();
  assert.equal(byId('boss').hidden, true);
  assert.match(byId('room-status').textContent, /Врата открыты/);
  g.enterRoom(4);
  assert.doesNotMatch(byId('room-status').textContent, /Врата открыты/);
});

test('the room points to offscreen groups and clears the hint while a foe is in view', () => {
  const g = game();
  g.cam.x=620;
  const enemies = g.WORLD.enemies;
  const status = () => {
    g.updateHUD();
    return g.document.getElementById('room-status').textContent;
  };
  enemies.push(g.createEnemyObj('stalker',510,435,1),g.createEnemyObj('stalker',444,435,1));
  assert.match(status(),/^←/);
  enemies[0].x=1730;
  assert.match(status(),/^←.*→$/);
  enemies[1].x=831;
  assert.doesNotMatch(status(),/[←→]/);
});

test('dialog blocks the HUD, repeated relics are counted, death clears the display', () => {
  const g = game();
  const byId = g.document.getElementById;
  g.pauseGame(true);
  assert.ok(byId('hud').inert);
  g.pauseGame(false);
  g.openRelicModal();
  assert.ok(byId('hud').inert);
  byId('cards-container').children[0].click();
  assert.ok(!byId('hud').inert);
  g.player.relics.push(g.player.relics[0]);
  g.updateHUD();
  assert.match(byId('inventory').textContent, /×2/);
  g.hurtPlayer(200, 0);
  g.loop(15);
  g.restore();
  assert.equal(byId('inventory').textContent, '');
  assert.equal(byId('relics-list').innerHTML, '');
});

test('resizing while paused reframes the arena without an extra physics step', () => {
  const g = game();
  g.pauseGame(true);
  g.player.x = 1540;
  let draws = 0;
  g.render = () => draws++;
  g.innerWidth = 360;
  g.innerHeight = 800;
  g.fire('resize');
  g.fire('resize');
  const w = g.document.getElementById('game').width;
  assert.equal(w, 562);
  assert.equal(draws, 1);
  assert.ok(g.cam.x < g.player.x && g.player.x < g.cam.x + w);
  assert.equal(g.player.x, 1540);
});

test('the return screen summarizes the old run without keeping its stats or blocking the next attempt', () => {
  const g = game();
  const byId = g.document.getElementById;
  g.enterRoom(3);
  g.player.souls = 202;
  g.hurtPlayer(1000,0);
  assert.ok(g.ritual.hidden);
  g.loop(16);
  g.awaitReturn();
  assert.equal(byId('result-room').textContent, '3');
  assert.equal(byId('result-ash').textContent, '+202');
  assert.equal(byId('result-bank').textContent, '202');
  byId('btn-summon').click();
  assert.equal(g.player.souls, 0);
  g.WORLD.enemies = [];
  g.fire('keydown', {code:'KeyD'});
  for (let n=2; n<140; n++) g.loop(16*n);
  assert.ok(g.player.x > 110);
  assert.ok(g.ritual.hidden);
});

test('the ignition cue reads the simulation window, resets on use, expiry and entering a room',()=>{
  const g=game(.7),p=g.player,w=g.WORLD;
  const el=g.document.getElementById;
  g.Relics.byId.get('spur').apply(p);
  assert.equal(el('ignite-cue').hidden,true);
  g.RelicCombat.rolled();
  g.updateHUD();
  assert.equal(el('ignite-cue').hidden,false);
  assert.equal(el('ignite-fill').style.transform,'scaleX(1)');
  p.igniteWindow=g.Relics.rules.spur.window/2;
  g.updateHUD();
  assert.equal(el('ignite-fill').style.transform,'scaleX(0.5)');
  const e=g.createEnemyObj('warden',p.x+40,w.FLOOR_Y,1);
  g.RelicCombat.melee(e,true,1);
  g.updateHUD();
  assert.ok(e.burning && el('ignite-cue').hidden);
  g.RelicCombat.rolled();p.igniteWindow=g.Physics.STEP/2;
  g.update(g.Physics.STEP);g.updateHUD();
  assert.equal(el('ignite-cue').hidden,true);
  g.RelicCombat.rolled();g.updateHUD();
  g.enterRoom(2);
  assert.equal(el('ignite-cue').hidden,true);
});
