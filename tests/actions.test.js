const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('./support/game.cjs');

test('stick has a single owner and jump handles multiple input sources', () => {
  const g = game();
  const zone = g.document.getElementById('stick-zone');
  const jump = g.document.getElementById('btn-jmp');
  zone.fire('pointerdown', { pointerId: 1, clientX: 125, clientY: 100, button: 0 });
  zone.fire('pointerdown', { pointerId: 2, clientX: 25, clientY: 100, button: 0 });
  assert.equal(g.input.x, 1);
  assert.equal(g.input.y, 0);
  jump.fire('pointerdown', { pointerId: 3, button: 0 });
  jump.fire('pointerdown', { pointerId: 4, button: 0 });
  jump.fire('lostpointercapture', { pointerId: 3 });
  assert.ok(g.input.jumpHeld);
  g.fire('keydown', { code: 'Space' });
  g.fire('pointercancel', { pointerId: 4 });
  assert.ok(g.input.jumpHeld);
  g.fire('keyup', { code: 'Space' });
  assert.ok(!g.input.jumpHeld);
  g.fire('pointercancel', { pointerId: 1 });
  assert.equal(g.input.x, 0);
});

test('opposed keys restore held direction and blur cannot leak buffered commands', () => {
  const g = game();
  const { input, player: p } = g;
  g.fire('keydown', { code: 'KeyD' });
  g.fire('keydown', { code: 'KeyA' });
  assert.equal(input.x, 0);
  g.fire('keyup', { code: 'KeyA' });
  assert.equal(input.x, 1);
  g.fire('keydown', { code: 'KeyJ' });
  g.fire('blur');
  g.fire('keydown', { code: 'KeyL' });
  g.loop(1000);
  assert.equal(input.x, 0);
  assert.ok(!input.atkPressed && !input.dashPressed);
  assert.equal(p.x, 110);
  g.fire('keydown', { code: 'Escape' });
  g.loop(1016);
  assert.equal(p.atkCd + p.dashCd, 0);
});

test('opening a shrine clears inputs and selecting twice grants only one relic', () => {
  const g = game();
  const { input, player: p } = g;
  g.fire('keydown', { code: 'KeyD' });
  g.openRelicModal();
  const card = g.document.getElementById('cards-container').children[0];
  g.fire('keydown', { code: 'KeyJ' });
  g.fire('keydown', { code: 'Digit1', key: '1' });
  card.click();
  assert.equal(p.relics.length, 1);
  assert.ok(g.WORLD.shrine.used);
  assert.equal(input.x, 0);
  assert.equal(input.atkPressed, false);
});

test('roll takes priority over parry, attack and buffered jump', () => {
  const { input, player: p, update } = game();
  Object.assign(input, { dashPressed: true, parryPressed: true, atkPressed: true, jumpBuffer: .16 });
  update(.016);
  assert.ok(p.dashTimer > 0);
  assert.equal(p.parryCd + p.atkCd + input.jumpBuffer, 0);
  for (let i = 0; i < 20; i++) update(.016);
  assert.equal(p.parryCd + p.atkCd + p.vy, 0);
});

test('roll or knockdown cancels the pending hit, recovery roll follows gravity', () => {
  for (const interrupt of ['roll', 'knockdown']) {
    const g = game(.9);
    const { input, player: p, update, WORLD: w } = g;
    const target = g.createEnemyObj('stalker', p.x + 42, w.FLOOR_Y, 1);
    w.enemies.push(target);
    input.atkPressed = true;
    update(.016);
    if (interrupt === 'knockdown') g.hurtPlayer(10, -20, true);
    input.dashPressed = true;
    update(.016);
    assert.ok(p.dashTimer > 0);
    if (interrupt === 'knockdown') assert.ok(p.vy > -190 && p.vy < 0);
    for (let i = 0; i < 12; i++) update(.016);
    assert.equal(target.hp, target.maxHp);
    assert.equal(p.comboStep, 0);
  }
});

test('single early tap queues exactly one follow-up, facing matches input', () => {
  const { input, player: p, update } = game();
  input.x = -1;
  input.atkPressed = true;
  update(.01);
  assert.equal(p.facing, -1);
  for (let i = 0; i < 19; i++) update(.01);
  input.atkPressed = true;
  for (let i = 0; i < 50; i++) update(.01);
  assert.equal(p.comboStep, 2);
});

test('a close finisher stops in front of its target in either direction', () => {
  for (const dir of [-1, 1]) {
    const g = game(.8);
    const { player: p, WORLD: w, Physics } = g;
    const victim = g.createEnemyObj('stalker', p.x + dir * 40, w.FLOOR_Y, 1, 300);
    w.enemies.push(victim);
    p.comboStep = 2;
    p.comboWindow = .35;
    Object.assign(g.input, { x: dir, atkPressed: true });
    for (let n = 0; n < 22; n++) {
      g.update(Physics.STEP);
      assert.ok((victim.x - p.x) * dir >= 32);
    }
    assert.ok(victim.hp < victim.maxHp);
  }
});

test('no body barrier when running, rolling or lunging beneath another tier', () => {
  for (const action of ['walk', 'roll', 'swing']) {
    const g = game(.8);
    const { player: p, WORLD: w, Physics } = g;
    const start = p.x;
    const victim = g.createEnemyObj('stalker', start + 16, w.FLOOR_Y, 1);
    if (action === 'swing') {
      victim.y -= 100;
      w.platforms.push({x: 100, y: w.FLOOR_Y - 100, w: 180, h: 22, type: 'plat'});
    }
    victim.state = 'stunned';
    victim.timer = 1;
    w.enemies.push(victim);
    Object.assign(g.input, { x: 1, dashPressed: action === 'roll', atkPressed: action === 'swing' });
    for (let n = 0; n < 28; n++) g.update(Physics.STEP);
    assert.ok(p.x > start + 22, action);
    assert.equal(victim.hp, victim.maxHp);
  }
});

test('a plunge lands on a platform and cannot also become a regular swing', () => {
  const g = game(.9);
  const { input, player: p, update, WORLD: w } = g;
  const platform = w.platforms[3];
  Object.assign(p, { x: platform.x + 5, y: platform.y - p.h - 5, grounded: false });
  const target = g.createEnemyObj('warden', p.x + 54, platform.y, 1);
  w.enemies.push(target);
  Object.assign(input, { y: 1, atkPressed: true });
  update(.016);
  assert.equal(p.y + p.h, platform.y);
  input.y = 0;
  for (let i = 0; i < 16; i++) update(.016);
  assert.equal(target.hp, target.maxHp - Math.round(p.dmg * 1.65));
});

test('only a reachable strike that can still be parried lights the shield', () => {
  const g = game();
  const { player: p, WORLD: w, input } = g;
  const boss = g.createEnemyObj('boss', p.x + 60, w.FLOOR_Y, 3);
  w.enemies.push(boss);
  Object.assign(boss, { state: 'windup', timer: .38 });
  const lit = () => {
    g.updateHUD();
    return g.document.getElementById('btn-parry').classList.contains('cue');
  };
  assert.ok(!lit());
  boss.timer = .24;
  assert.ok(lit());
  p.parryCd = .08;
  assert.ok(!lit());
  p.parryCd = 0;
  boss.facing = 1;
  assert.ok(!lit());
  boss.facing = -1;
  w.platforms.push({x:p.x+42, y:270, w:12, h:165, type:'wall'});
  assert.ok(!lit());
  w.platforms.pop();
  input.parryPressed = true;
  for (let i = 0; i < 30; i++) g.update(g.Physics.STEP);
  assert.equal(boss.state, 'stunned');
  assert.equal(p.hp, p.maxHp);
  assert.ok(!lit());
});

test('a parry cannot turn into an automatic ledge catch', () => {
  const { player: p, input, update, WORLD: w } = game(.5);
  const wall = w.platforms[3];
  Object.assign(p, {x:wall.x-p.w, y:wall.y-14, vy:30, grounded:false});
  Object.assign(input, {x:1, parryPressed:true});
  update(.016);
  assert.ok(p.parryWindow > 0);
  assert.equal(p.ledgeGrab, null);
});

test('only the final recovery of a resolved swing can flow into a guard', () => {
  const {player:p,input,update,Physics}=game();
  input.atkPressed=true;
  update(Physics.STEP);
  input.parryPressed=true;
  update(Physics.STEP);
  assert.ok(!p.parryWindow && !p.atkHitChecked);
  while (p.atkTimer>.075) update(Physics.STEP);
  assert.ok(p.atkHitChecked && p.atkTimer>0);
  input.parryPressed=true;
  update(Physics.STEP);
  assert.ok(p.parryWindow>.30 && !p.atkTimer && p.atkCd>0);
});

test('a diagonal stick run stays on a platform until down is deliberate', () => {
  const g = game();
  const zone = g.document.getElementById('stick-zone');
  const move = (x,y) => g.fire('pointermove', {pointerId:4, clientX:75+x, clientY:75+y});
  zone.fire('pointerdown', {pointerId:4, clientX:75, clientY:75, button:0});
  move(50,50);
  assert.ok(g.input.x > .7);
  assert.equal(g.input.y, 0);
  move(30,60);
  assert.equal(g.input.y, 1);
  move(40,38);
  assert.equal(g.input.y, 1);
  move(50,25);
  assert.equal(g.input.y, 0);
});

test('a late counter waits for guard recovery, cannot cancel the guard or replay early input',()=>{
  for (const timing of ['together','early','late','pause','roll']) {
    const g=game(.89);
    const {player:p,input,WORLD:w,Physics:{STEP}}=g;
    const e=g.createEnemyObj('stalker',p.x+50,w.FLOOR_Y,1,500);
    w.enemies.push(e);
    Object.assign(e,{timer:.19,state:'windup'});
    input.parryPressed=true;
    let attacks=0,parried=false,queued=false;
    for(let n=0;n<94;n++){
      if (timing==='together' && n===0 || timing==='early' && n===8) input.atkPressed=true;
      if (!queued && p.parryWindow>0 && p.parryWindow<.07 && !['together','early'].includes(timing)) {
        queued=true;
        input.atkPressed=true;
      }
      const was=p.atkTimer>0;
      g.update(STEP);
      parried ||= e.state==='stunned';
      if (p.atkTimer>0 && !was) attacks++;
      if (p.parryWindow>0) assert.equal(p.atkTimer,0);
      if (input.attackBuffer>0 && timing==='pause') {g.pauseGame(true);g.pauseGame(false);}
      if (input.attackBuffer>0 && timing==='roll') input.dashPressed=true;
    }
    assert.ok(parried);
    assert.equal(attacks,timing==='late'?1:0,timing);
    if (timing==='late') assert.ok(e.hp<500);
  }
});
