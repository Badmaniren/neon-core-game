// All windows are measured in simulation seconds. The renderer reads the
// same windup timer and reach that the damage check uses.
const ENEMY_STYLE = {
  stalker: { scale: .85, speed: 155, range: 62, windup: .42, lunge: 225, recover: .16, cooldown: .85, sight: 250 },
  wraith:  { scale: .94, speed: 178, range: 62, windup: .46, lunge: 270, recover: .20, cooldown: 1, sight: 255 },
  warden:  { scale: .94, speed: 105, range: 76, windup: .55, lunge: 180, recover: .26, cooldown: 1.25, sight: 240 },
  boss:    { scale: 1.32, speed: 145, range: 94, windup: .65, lunge: 260, recover: .36, cooldown: 1.10, sight: 450 }
};
const ENEMY_CONTACT = .10;
const SLAM_OFFSET = Math.round(64 * ENEMY_STYLE.boss.scale);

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

// Don't promise a floor wave on a balcony or beyond the arena wall. A
// lunge or knockback can cancel a preview but cannot add an unannounced wave.
function canSlam(e, cx) {
  const y = WORLD.FLOOR_Y - 6;
  return e.y+e.h>=y && hasLineOfSight(cx,y,cx+e.facing*SLAM_OFFSET,y);
}

function bossSlam(e, cx) {
  if (e.waveReady===false || !canSlam(e,cx)) return;
  const x = cx + e.facing * SLAM_OFFSET;
  const y = WORLD.FLOOR_Y - 6;
  cam.shake = 10;
  sfx.thunder();
  spawnParticles(x, y, '#ffa743', 15, 190, 450);
  WORLD.shockwaves.push({ x, vx:e.facing*360, life:1.1 });
}

// The rooms have at most two tiers. Use the shared span for BOTH jumps.
// Aiming at the player's feet in midair overshoots the intermediate ledge.
function stepPoint(e, tx, feet) {
  const here=e.y+e.h, cx=e.x+e.w/2;
  let target, support;
  for (const p of WORLD.platforms) {
    if (p.type!=='plat') continue;
    if (Math.abs(p.y-feet)<=6 && tx>=p.x-14 && tx<=p.x+p.w+14) target=p;
    if (p.y===here && e.x+e.w>p.x && e.x<p.x+p.w) support=p;
  }
  if (!target) return null;
  const margin=e.w/2+4;
  for (const p of WORLD.platforms) {
    const step=here-p.y;
    if (p.type!=='plat' || step<20 || step>Physics.STEP_HEIGHT+1 ||
        p.y<target.y || p.y-target.y>Physics.STEP_HEIGHT+1) continue;
    const left=Math.max(p.x,target.x,support ? support.x : 0)+margin;
    const right=Math.min(p.x+p.w,target.x+target.w,support ? support.x+support.w : WORLD.roomWidth)-margin;
    if (left>right) continue;
    const x=Math.max(left,Math.min(right,tx));
    if (hasLineOfSight(cx,here-1,x,here-1)) return x;
  }
  return null;
}

function followTarget(e, style, tx, feet, stop, dt) {
  const cx = e.x + e.w / 2;
  const rise = e.y + e.h - feet;
  let goal = tx;
  const flying = e.type === 'wraith';
  if (e.landingX!=null) goal=e.landingX;
  else if (!flying && e.grounded && rise > 66 && !e.legBroken) {
    const point=stepPoint(e,tx,feet);
    if (point!==null) goal=point;
    if (point!==null && Math.abs(goal-cx)<21) {
      e.landingX=goal;
      e.vy = -Physics.JUMP_SPEED;
      e.grounded = false;
    }
  }
  const dx = goal - cx;
  if (Math.abs(dx) > 1) e.facing = Math.sign(dx);
  const speed = (e.legBroken ? 46 : style.speed) * (e.chilled>0 ? Relics.rules.frost.speed : 1);
  const desired = Math.abs(dx) > (e.landingX!=null || Math.abs(rise)>60 ? 5 : stop) ? e.facing * speed : 0;
  e.vx = Physics.approach(e.vx, desired, speed * 9 * dt);
  return !flying && e.landingX==null && rise < -65 && Math.abs(dx) < 150;
}

// Plant the rear foot when crowded. Never turn a committed swing, retreat
// off a ledge, or move the player. The final downswing stays planted.
function loadStrike(e, dx, dy, dt) {
  e.vx *= Math.exp(-14*dt);
  const gap=dx*e.facing;
  const crowd=(player.w+e.w)*.55-gap;
  if (e.timer<.12 || gap<0 || crowd<=0 || Math.abs(dy)>40 || e.legBroken) return;
  const rear=e.x+e.w/2-e.facing*(e.w/2+3);
  const floor=e.y+e.h;
  if (e.type!=='wraith' && (!e.grounded || !WORLD.platforms.some(
    p=>p.y===floor && rear>=p.x && rear<=p.x+p.w))) return;
  e.vx = -e.facing*Math.min(94,crowd/dt);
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
    loadStrike(e,dx,dy,dt);
    if (e.timer <= 0) {
      e.state = 'strike';
      e.timer = ENEMY_CONTACT;
      e.connected = false;
      e.vx = e.facing * (e.legBroken ? 80 : style.lunge);
      enemyStrike(e, style, dx, dy, visible);
    }
  } else if (e.state === 'strike') {
    if (e.timer > 1e-8) enemyStrike(e, style, dx, dy, visible);
    else {
      if (e.type === 'boss') bossSlam(e,cx);
      // Recover in the committed direction. Keep the original attack
      // cadence by counting recovery as part of the cooldown.
      e.state = 'recover';
      e.timer = style.recover;
      e.atkCooldown = style.cooldown + ENEMY_CONTACT;
      e.vx *= Math.exp(-18 * dt);
    }
  } else if (e.state === 'recover') {
    e.vx *= Math.exp(-18 * dt);
    if (e.timer<=0) e.state='chase';
  } else if (active) {
    const stop = style.range - 20;
    // At a two-way crossing, changing levels while the player is still
    // airborne can make both fighters swap floors indefinitely. Track X
    // throughout the jump, then follow the surface the player landed on.
    // Knockback clears grounded while the feet still touch the floor.
    const feet=player.y+player.h;
    const level=player.grounded || feet>=WORLD.FLOOR_Y ? feet : e.y+e.h;
    drop = followTarget(e, style, px, level, stop, dt);
    if (Math.abs(dx) <= stop + 3 && Math.abs(dy) < 46 && e.atkCooldown <= 0 &&
        !e.disarmed && (e.grounded || e.type === 'wraith')) {
      e.facing = dx >= 0 ? 1 : -1;
      e.state = 'windup';
      if (e.type==='boss') e.waveReady=canSlam(e,cx);
      if (e.type==='wraith') e.attackY=player.y-4;
      sfx.warning(e.type === 'boss');
      // Snapshot the windup once. Thawing cannot shorten a visible cue.
      e.timer = e.atkDuration = style.windup + (e.chilled>0 ? Relics.rules.frost.windup : 0);
    }
  } else {
    e.vx *= Math.exp(-9 * dt);
  }
  const oldX = e.x;
  const step = e.vx * dt;
  const travel = e.state === 'windup' || e.state === 'strike' || e.state === 'recover' || (active && e.state === 'chase' && !e.disarmed)
    ? lungeDistance(e, player, step) : step;
  if (Physics.moveX(e, travel, WORLD.platforms) || step !== travel) e.vx = 0;
  e.stepPhase += Math.abs(oldX - e.x) * Physics.STRIDE_PHASE / style.scale;
  if (e.type === 'wraith') {
    const committed=e.state==='windup' || e.state==='strike' || e.state==='recover';
    const target = committed ? (e.attackY ?? e.y) : active ? player.y-4 : e.restY;
    const targetY = Math.min(WORLD.FLOOR_Y - e.h - 10, target);
    Physics.moveY(e, (targetY - e.y) * dt * 3.8, WORLD.platforms, true);
  } else {
    e.vy = Math.min(800, e.vy + GRAVITY * dt);
    e.grounded = !!Physics.moveY(e, e.vy * dt, WORLD.platforms, drop);
    if (e.grounded) e.landingX=null;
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
