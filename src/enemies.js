// All windows are measured in simulation seconds. The renderer reads the
// same windup timer and reach that the damage check uses.
const ENEMY_STYLE = {
  stalker: { scale: .85, speed: 155, range: 62, windup: 0.42, lunge: 225, cooldown: 0.85, sight: 250 },
  wraith:  { scale: .94, speed: 178, range: 62, windup: 0.46, lunge: 270, cooldown: 1.00, sight: 255 },
  warden:  { scale: .94, speed: 105, range: 76, windup: 0.55, lunge: 180, cooldown: 1.25, sight: 240 },
  boss:    { scale: 1.32, speed: 145, range: 94, windup: 0.65, lunge: 260, cooldown: 1.10, sight: 450 }
};

function tickWounds(e, dt) {
  if (e.bleedTimer <= 0 && !e.gutsSpilled) return;
  const bleedTime = Math.min(e.bleedTimer, dt);
  e.bleedTimer -= bleedTime;
  // The old damage depended on whether a random blood particle appeared.
  e.hp -= 3.5 * (e.gutsSpilled ? dt : bleedTime);
  if (e.hp <= 0) {
    finishEnemy(e, 0, 'daggers');
    return;
  }
  if (fxRandom() < dt * 6) spawnParticles(e.x + e.w / 2, e.y + e.h * 0.6, '#b72744', 1, 40, 300);
}

function enemyStrike(e, style, dx, dy, visible) {
  if (e.connected || !visible || dx * e.facing < -8 || Math.abs(dx) > style.range || Math.abs(dy) >= 53) return;
  e.connected = true;
  if (player.parryWindow > 0) {
    sfx.parryClang();
    hitstopTimer = 0.095;
    cam.shake = 9;
    e.state = 'stunned';
    e.timer = e.type === 'boss' ? 1.5 : 2.3;
    e.vx = -e.facing * 260;
    const side = -e.facing;
    strikeSparks(player.x + player.w/2 + side*17,player.y+26,side,'parry');
    feedback.pulse(29);
    addFloatText(e.x + e.w / 2, e.y - 16, 'Парирование', '#a2e2ef', true);
    RelicCombat.parry(e);
    if (player.chainLightning) triggerChainLightning(e, Math.round(player.dmg * 0.85));
  } else {
    const heavy = e.type === 'warden' || e.type === 'boss' || player.offBalanceTimer > 0;
    hurtPlayer(e.dmg, e.facing * (heavy ? 380 : 250), heavy);
  }
}

// The first half of the swing can be parried. Only after that window does
// the maul reach the floor. The crest travels in the committed direction.
function bossSlam(e, cx, style) {
  if (e.y + e.h < WORLD.FLOOR_Y - 6) return;
  const x = cx + e.facing * Math.round(64 * style.scale);
  const y = WORLD.FLOOR_Y - 6;
  if (!hasLineOfSight(cx,y,x,y)) return;
  cam.shake = 10;
  sfx.thunder();
  spawnParticles(x, y, '#ffa743', 15, 190, 450);
  WORLD.shockwaves.push({ x, vx:e.facing*360, life:1.1 });
}

// Follow one reachable step at a time. Head for the overlapping part
// of the next ledge instead of walking into the column below the target.
function followTarget(e, style, tx, feet, stop, dt) {
  const cx = e.x + e.w / 2;
  const rise = e.y + e.h - feet;
  let goal = tx;
  const flying = e.type === 'wraith';
  if (!flying && e.grounded && rise > 66 && !e.legBroken) {
    let distance = Infinity;
    for (const p of WORLD.platforms) {
      const step = e.y + e.h - p.y;
      if (p.type !== 'plat' || step < 20 || step > Physics.STEP_HEIGHT + 1) continue;
      const point = Math.max(p.x + e.w / 2, Math.min(p.x + p.w - e.w / 2, tx));
      const cost = Math.abs(cx - point) + Math.abs(point - tx);
      if (cost >= distance || cost > 350 || !hasLineOfSight(cx, e.y + 10, point, p.y - 10)) continue;
      distance = cost;
      goal = point;
    }
    if (Number.isFinite(distance) && Math.abs(goal - cx) < 24) {
      e.vy = -Physics.JUMP_SPEED;
      e.grounded = false;
    }
  }
  const dx = goal - cx;
  if (Math.abs(dx) > 1) e.facing = Math.sign(dx);
  const speed = (e.legBroken ? 46 : style.speed) * (e.chilled>0 ? .5 : 1);
  const desired = Math.abs(dx) > (Math.abs(rise) > 60 ? 5 : stop) ? e.facing * speed : 0;
  e.vx = Physics.approach(e.vx, desired, speed * 9 * dt);
  return !flying && rise < -65 && Math.abs(dx) < 150;
}

function updateEnemy(e, dt, px, py) {
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  const dx = px - cx, dy = py - cy;
  const style = ENEMY_STYLE[e.type];
  const visible = hasLineOfSight(cx, cy, px, py);
  const distance = Math.hypot(dx, dy);
  const active = visible && distance < (e.alert ? 510 : style.sight);
  let drop = false;
  e.alert = active;
  e.flashTimer = Math.max(0, e.flashTimer - dt);
  e.atkCooldown = Math.max(0, e.atkCooldown - dt);
  const previousTimer = e.timer;
  e.timer -= dt;
  if (e.state === 'stunned' || e.state === 'stagger') {
    e.vx *= Math.exp(-5.5 * dt);
    if (e.timer <= 0) e.state = 'chase';
  } else if (e.disarmed && e.weapon) {
    const dw = e.weapon;
    drop = followTarget(e, style, dw.x, dw.y, 8, dt);
    if (Math.abs(dw.x - cx) < 26 && Math.abs(e.y + e.h - dw.y) < 36 && hasLineOfSight(cx, cy, dw.x, dw.y)) {
      e.disarmed = false;
      const idx = WORLD.droppedWeapons.indexOf(dw);
      if (idx >= 0) WORLD.droppedWeapons.splice(idx, 1);
      e.weapon = null;
      e.atkCooldown = 0.35;
      addFloatText(cx, e.y - 16, 'Снова в строю', '#ffbe42');
    }
  } else if (e.state === 'windup') {
    e.vx *= Math.exp(-14 * dt);
    if (e.timer <= 0) {
      e.state = 'strike';
      e.timer = 0.20;
      e.connected = false;
      e.vx = e.facing * (e.legBroken ? 80 : style.lunge);
      enemyStrike(e, style, dx, dy, visible);
    }
  } else if (e.state === 'strike') {
    if (e.timer > 0.10) enemyStrike(e, style, dx, dy, visible);
    else {
      if (e.type === 'boss' && previousTimer > .10) bossSlam(e,cx,style);
      e.vx *= Math.exp(-18 * dt);
    }
    if (e.timer <= 0) {
      e.state = 'chase';
      e.atkCooldown = style.cooldown;
    }
  } else if (active) {
    const stop = style.range - 20;
    drop = followTarget(e, style, px, player.y + player.h, stop, dt);
    if (Math.abs(dx) <= stop + 3 && Math.abs(dy) < 46 && e.atkCooldown <= 0 &&
        !e.disarmed && (e.grounded || e.type === 'wraith')) {
      e.facing = dx >= 0 ? 1 : -1;
      e.state = 'windup';
      sfx.warning(e.type === 'boss');
      // Snapshot the windup once. Thawing cannot shorten a visible cue.
      e.timer = e.atkDuration = style.windup + (e.chilled>0 ? .18 : 0);
    }
  } else {
    e.vx *= Math.exp(-9 * dt);
  }
  const oldX = e.x;
  const step = e.vx * dt;
  const travel = e.state === 'strike' || (active && e.state === 'chase' && !e.disarmed)
    ? lungeDistance(e, player, step) : step;
  if (Physics.moveX(e, travel, WORLD.platforms) || step !== travel) e.vx = 0;
  e.stepPhase += Math.abs(oldX - e.x) * Physics.STRIDE_PHASE / style.scale;
  if (e.type === 'wraith') {
    const target = active ? player.y - 4 : e.restY;
    const targetY = Math.min(WORLD.FLOOR_Y - e.h - 10, target);
    Physics.moveY(e, (targetY - e.y) * dt * 3.8, WORLD.platforms, true);
  } else {
    e.vy = Math.min(800, e.vy + GRAVITY * dt);
    e.grounded = !!Physics.moveY(e, e.vy * dt, WORLD.platforms, drop);
  }
}

// Soft separation prevents several pursuers merging into one silhouette.
// The player can always roll through and walls still have priority.
function separateEnemies(dt) {
  const list = WORLD.enemies;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e.hp <= 0 || !e.alert) continue;
    for (let j = 0; j < i; j++) {
      const other = list[j];
      if (other.hp <= 0 || Math.abs(other.y + other.h - e.y - e.h) > 32) continue;
      const dx = other.x + other.w / 2 - e.x - e.w / 2;
      const overlap = (e.w + other.w) * 0.46 - Math.abs(dx);
      if (overlap <= 0) continue;
      const push = (Math.sign(dx) || 1) * Math.min(overlap * 0.5, 100 * dt);
      Physics.moveX(e, -push, WORLD.platforms);
      Physics.moveX(other, push, WORLD.platforms);
    }
  }
}

function updateEnemies(dt, px, py) {
  for (let i = WORLD.enemies.length - 1; i >= 0; i--) {
    const e = WORLD.enemies[i];
    if (e.hp <= 0) continue;
    RelicCombat.condition(e,dt);
    if (e.hp <= 0) continue;
    tickWounds(e, dt);
    if (e.hp > 0) updateEnemy(e, dt, px, py);
    if (pendingRoom !== null) return;
  }
  // A parried lightning hit can kill an already updated enemy.
  for (let i = WORLD.enemies.length - 1; i >= 0; i--) {
    if (WORLD.enemies[i].hp <= 0) WORLD.enemies.splice(i, 1);
  }
  separateEnemies(dt);
}
