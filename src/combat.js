// A roll cancels an unfinished swing. Parry and attack cannot both spend
// their cooldowns on one input tick. Cooldowns survive an interruption.
function interruptAction() {
  player.atkTimer = player.comboWindow = player.comboStep = player.parryWindow = 0;
  player.skidTimer = player.offBalanceTimer = player.flipAngle = 0;
  player.downSmash = player.isWallFlipping = player.climbing = player.variableJump = false;
  input.attackBuffer = 0;
}

function startRoll() {
  interruptAction();
  const recovery = player.knockdown;
  player.knockdown = false;
  player.knockdownTimer = 0;
  player.recoveryRoll = recovery;
  player.dashDuration = recovery ? 0.24 : 0.22;
  player.dashTimer = player.dashDuration;
  player.dashCd = player.dashCdMax * (recovery ? 0.5 : 1);
  player.invuln = Math.max(player.invuln, recovery ? 0.35 : 0.28);
  if (input.x) player.facing = Math.sign(input.x);
  player.vx = player.facing * (recovery ? 520 : 680);
  player.vy = recovery ? -190 : 0;
  sfx.dash();
  spawnParticles(player.x + player.w / 2, player.y + player.h / 2, '#c4a46c', 10, 160, 0);
  if (recovery) addFloatText(player.x + player.w / 2, player.y - 18, 'Перекат', '#a2e2ef', true);
}

const PARRY_DURATION = .28;

function canParry() {
  return player.atkTimer <= 0 && !player.downSmash && !player.knockdown &&
    !player.ledgeGrab && player.offBalanceTimer <= 0 && player.parryCd <= 0 && player.dashTimer <= 0;
}

// Leave several ticks for the input to arrive before the window expires.
// Only recommend a block that can be made now against a reachable strike.
function parryCue(e) {
  if (e.state !== 'windup' || e.timer > PARRY_DURATION - .035 || !canParry()) return false;
  const dx = player.x + player.w / 2 - e.x - e.w / 2;
  const dy = player.y + player.h / 2 - e.y - e.h / 2;
  return dx * e.facing >= -8 && Math.abs(dx) <= ENEMY_STYLE[e.type].range &&
    Math.abs(dy) < 53 && hasLineOfSight(e.x + e.w / 2, e.y + e.h / 2,
      player.x + player.w / 2, player.y + player.h / 2);
}

function updateActions(dt) {
  if (player.knockdown) {
    player.knockdownTimer -= dt;
    if (player.knockdownTimer <= 0 && player.grounded) {
      player.knockdown = false;
      player.squashY = 0.72;
    }
  }

  if (input.dashPressed && player.dashCd <= 0 && player.dashTimer <= 0) startRoll();
  input.dashPressed = false;
  if (player.dashTimer > 0) {
    input.jumpBuffer = input.attackBuffer = 0;
    input.atkPressed = input.parryPressed = false;
    player.flipAngle = 2 * Math.PI * (1 - player.dashTimer / player.dashDuration);
    for (let i = WORLD.barrels.length - 1; i >= 0; i--) {
      const b = WORLD.barrels[i];
      if (rectOverlap(player.x, player.y, player.w, player.h, b.x, b.y, b.w, b.h)) breakBarrel(i);
    }
    return;
  }
  if (player.isWallFlipping) {
    player.flipAngle += dt * 19;
    if (player.flipAngle >= Math.PI * 2 || player.grounded) {
      player.isWallFlipping = false;
      player.flipAngle = 0;
    }
  }

  if (player.atkTimer > 0) {
    player.atkTimer = Math.max(0, player.atkTimer - dt);
    const progress = 1 - player.atkTimer / player.atkDuration;
    if (!player.atkHitChecked && !player.downSmash && progress >= 0.42) executeWeaponImpact();
  }

  const free = player.atkTimer <= 0 && !player.downSmash && !player.knockdown && player.offBalanceTimer <= 0;
  if (input.parryPressed && canParry()) {
    player.parryWindow = PARRY_DURATION;
    player.parryCd = player.parryCdMax;
    player.skidTimer = 0;
    if (input.x) player.facing = Math.sign(input.x);
    player.vx *= 0.2;
    sfx.slash(1);
  }
  input.parryPressed = false;

  // Keep a single early tap near the end of a swing, never auto-repeat.
  input.attackBuffer = input.atkPressed ? 0.115 : Math.max(0, input.attackBuffer - dt);
  input.atkPressed = false;
  if (player.knockdown || player.parryWindow > 0 || player.downSmash) input.attackBuffer = 0;
  if (free && input.attackBuffer > 0 && player.atkCd <= 0) {
    input.attackBuffer = 0;
    startAttackSwing();
  }
}

function startAttackSwing() {
  if (input.x) player.facing = Math.sign(input.x);
  player.skidTimer = 0;
  if (!player.grounded && input.y > 0.4) {
    player.atkHitChecked = true;
    player.comboWindow = player.comboStep = 0;
    player.downSmash = true;
    player.vy = 730;
    player.atkTimer = 0.38;
    player.atkDuration = 0.38;
    player.atkCd = 0.45 * player.atkSpeedMult;
    player.atkCdMax = player.atkCd;
    sfx.slash(3);
    return;
  }

  if (player.comboWindow > 0 && player.comboStep < 3) {
    player.comboStep++;
  } else {
    player.comboStep = 1;
  }

  const isFinisher = player.comboStep === 3;
  const isHammer = player.weaponType === 'hammer';
  const isDaggers = player.weaponType === 'daggers';

  player.atkDuration = (isFinisher ? (isHammer ? 0.42 : 0.34) : (isDaggers ? 0.16 : 0.24)) * player.atkSpeedMult;
  player.atkTimer = player.atkDuration;
  player.atkHitChecked = false; // Сам урон нанесётся в фазе разгибания локтя (когда клинок летит в цель!)
  player.atkCd = (isFinisher ? 0.58 : (player.comboStep === 2 ? 0.30 : 0.26)) * player.atkSpeedMult;
  player.atkCdMax = player.atkCd;
  player.comboWindow = isFinisher ? 0 : 0.78;

  const lunge = isFinisher ? (isHammer ? 350 : 290) : (isDaggers ? 210 : 165);
  player.vx = player.facing * lunge;
  sfx.slash(player.comboStep, isDaggers ? 1.4 : (isHammer ? 0.72 : 1.0));
}

// Вызывается в пиковой фазе удара (когда рука с оружием реально рассекает воздух перед собой)
function attackReach(p) {
  const base = p.weaponType === 'hammer' ? 76 : p.weaponType === 'daggers' ? 48 : 70;
  return base + (p.comboStep === 3 ? 16 : 0) + p.rangeBonus;
}

// A committed lunge has a stopping distance. Walking, jumping and rolling
// still pass freely through opponents. Only limit the closing component,
// never pull either fighter backwards when they already overlap.
function lungeDistance(attacker, target, travel) {
  const dx = target.x + target.w/2 - attacker.x - attacker.w/2;
  const spacing = (attacker.w + target.w) * .56;
  if (travel * dx <= 0 || Math.abs(dx) >= spacing + Math.abs(travel) ||
      Math.abs(target.y + target.h/2 - attacker.y - attacker.h/2) >= 42) return travel;
  return Math.sign(travel) * Math.max(0, Math.abs(dx) - spacing);
}

function executeWeaponImpact() {
  player.atkHitChecked = true;
  const isFinisher = player.comboStep === 3;
  const isHammer = player.weaponType === 'hammer';
  const isDaggers = player.weaponType === 'daggers';

  const reach = attackReach(player);
  const pxCenter = player.x + player.w / 2;
  const pyCenter = player.y + player.h / 2;
  const hitX = player.facing === 1 ? pxCenter : pxCenter - reach;
  // Высота удара зависит от шага комбо: 1 — в живот/грудь, 2 — снизу вверх в голову, 3 — сверху вниз!
  const hitY = player.y + (player.comboStep === 1 ? 18 : (player.comboStep === 2 ? -4 : 6));
  const hitW = reach;
  const hitH = player.h - 6;

  let hitAnything = false;

  for (const chain of WORLD.chains) {
    let touched = false;
    for (let i=1; i<chain.nodes.length; i++) {
      const n = chain.nodes[i];
      if (n.x < hitX || n.x > hitX + hitW || n.y < hitY - 6 || n.y > hitY + hitH ||
          !hasLineOfSight(pxCenter, pyCenter, n.x, n.y)) continue;
      n.vx = player.facing * 250;
      touched = true;
    }
    if (touched) {
      chain.awake = true;
      sfx.chainClink();
    }
  }

  // 2. Перерубание цепей люстр
  WORLD.chandeliers.forEach(c => {
    if (c.state === 'hanging' && c.x >= hitX && c.x <= hitX + reach && hitY < c.y + 12 &&
        hasLineOfSight(pxCenter, pyCenter, c.x, Math.min(pyCenter, c.y))) {
      c.state = 'falling'; c.vy = 60;
      hitAnything = true;
      sfx.parryClang();
      spawnParticles(c.x, c.y - 20, '#ffbe42', 14, 220);
      addFloatText(c.x, c.y - 25, 'Цепь рассечена', '#ffbe42', true);
    }
  });

  // 3. Разрушение бочек
  for (let i = WORLD.barrels.length - 1; i >= 0; i--) {
    const b = WORLD.barrels[i];
    if (rectOverlap(hitX, hitY, hitW, hitH, b.x, b.y, b.w, b.h) &&
        hasLineOfSight(pxCenter, pyCenter, b.x + b.w / 2, b.y + b.h / 2)) {
      hitAnything = true;
      breakBarrel(i);
    }
  }

  // 4. АНАТОМИЧЕСКОЕ ПОПАДАНИЕ ПО ВРАГАМ (РАНЫ, КИШКИ, ПЕРЕЛОМЫ НОГ, ОТРУБАНИЕ)
  WORLD.enemies.forEach(e => {
    if (e.hp <= 0) return;
    const exCenter = e.x + e.w / 2, eyCenter = e.y + e.h / 2;
    if (rectOverlap(hitX, hitY, hitW, hitH, e.x, e.y, e.w, e.h) &&
        hasLineOfSight(pxCenter, pyCenter, exCenter, eyCenter)) {
      hitAnything = true;
      const stunnedBonus = (e.state === 'stunned' || e.legBroken) ? 1.6 : 1.0;
      const isCrit = isFinisher || e.state === 'stunned' || Math.random() < player.critChance;
      const dmg = Math.round(player.dmg * (isFinisher ? 1.5 : 1.0) * (isCrit ? 1.65 : 1.0) * stunnedBonus);

      // Локальная точка раны на теле врага
      const relX = (fxRandom() - 0.5) * (e.w * 0.45);
      const relY = player.comboStep === 1 ? 6 : (player.comboStep === 2 ? -10 : 12);
      if (e.wounds.length < 6) {
        e.wounds.push({ rx: relX, ry: relY, type: isHammer ? 'crush' : 'cut' });
      }

      // ЭФФЕКТЫ ПО ТИПУ ОРУЖИЯ:
      if (isHammer) {
        // МОЛОТ: Дробит ноги, выбивает оружие и швыряет врагов через зал!
        const knockForce = isFinisher ? 560 : 340;
        applyAnatomyDamage(e, dmg, player.facing * knockForce, isCrit, 'hammer');

        // Перелом ноги (враг падает и ползёт!)
        if (e.hp > 0 && !e.legBroken && e.type !== 'wraith' && e.type !== 'boss' && (isFinisher || e.hp < e.maxHp * 0.6)) {
          e.legBroken = true;
          sfx.boneSnap();
          addFloatText(exCenter, e.y - 22, 'Перелом', '#ff9d2e', true);
          // Оторванная голень отлетает в сторону
          WORLD.corpses.push({
            x: exCenter, y: e.y + e.h - 10,
            vx: player.facing * 260, vy: -190,
            rot: 0, vrot: 12,
            kind: 'leg', enemyType: e.type
          });
        }
        // Выбивание оружия из рук врага!
        if (e.hp > 0 && !e.disarmed && e.type !== 'wraith' && e.type !== 'boss' && Math.random() < 0.55) {
          e.disarmed = true;
          sfx.parryClang();
          addFloatText(exCenter, e.y - 36, 'Обезоружен', '#ffd269', false);
          e.weapon = {
            x: exCenter, y: eyCenter,
            vx: player.facing * (180 + Math.random() * 140),
            vy: -260,
            rot: 0,
            ownerType: e.type
          };
          WORLD.droppedWeapons.push(e.weapon);
        }
      } else if (isDaggers) {
        // КИНЖАЛЫ: Вспарывают живот, выпускают кишки и вешают кровотечение!
        applyAnatomyDamage(e, dmg, player.facing * 140, isCrit, 'daggers');
        e.bleedTimer = 3.5;
        if (e.hp > 0 && !e.gutsSpilled && e.type !== 'wraith' && (isCrit || e.hp < e.maxHp * 0.55)) {
          spillEnemyGuts(e);
        }
      } else {
        // МЕЧ (КЛЕЙМОР): Рассекает плоть, вспарывает живот и РАЗРУБАЕТ ПОПОЛАМ при добивании!
        applyAnatomyDamage(e, dmg, player.facing * (isFinisher ? 340 : 210), isCrit, 'greatsword');
        if (e.hp > 0 && !e.gutsSpilled && e.type !== 'wraith' && player.comboStep === 1 && e.hp < e.maxHp * 0.5) {
          spillEnemyGuts(e);
        }
      }

      if ((isFinisher || e.state === 'stunned') && player.chainLightning) {
        triggerChainLightning(e, Math.round(dmg * 0.65));
      }
    }
  });

  if (hitAnything) {
    hitstopTimer = isFinisher ? 0.07 : 0.035;
    cam.shake = isFinisher ? 10 : 4.5;
    feedback.pulse(isFinisher ? 40 : 16);
  } else if (isFinisher && !isDaggers && !player.noOverswing && player.grounded) {
    // ПРОМАХ ТЯЖЁЛЫМ УДАРОМ -> МЕЧ ИЛИ МОЛОТ ТЯНЕТ ЗА СОБОЙ И ВАЛИТ НА КОЛЕНО!
    player.offBalanceTimer = isHammer ? 0.60 : 0.42;
    player.vx = player.facing * (isHammer ? 420 : 340);
    player.atkCd = 0.72;
    player.atkCdMax = 0.72;
    cam.shake = 5;
    spawnParticles(pxCenter, player.y + player.h, '#9296a0', 9, 150, 300);
    addFloatText(pxCenter, player.y - 18, 'Потеря равновесия', '#ffae38', false);
  }
}

function spillEnemyGuts(e) {
  e.gutsSpilled = true;
  spawnParticles(e.x + e.w / 2, e.y + e.h * 0.55, '#d46a7e', 14, 210);
  addFloatText(e.x + e.w / 2, e.y - 20, 'Кровотечение', '#e03448', true);
}

function applyAnatomyDamage(e, dmg, knockVx, isCrit, weaponKind) {
  if (e.hp <= 0) return;
  e.hp -= dmg;
  e.alert = true;
  e.vx = e.type === 'boss' ? knockVx * 0.35 : knockVx;
  e.vy = weaponKind === 'hammer' ? -220 : (e.type === 'boss' ? -50 : -125);
  e.flashTimer = 0.11;
  if (e.state !== 'stunned' && e.type !== 'boss') {
    e.state = 'stagger';
    e.timer = weaponKind === 'hammer' ? 0.42 : 0.25;
  }

  sfx.impact(weaponKind === 'hammer' || isCrit);
  spawnParticles(e.x + e.w / 2, e.y + e.h / 2, '#e03448', isCrit ? 18 : 10, 270);
  addFloatText(e.x + e.w / 2, e.y - 8, isCrit ? `${dmg}!` : `${dmg}`, isCrit ? '#ffbe42' : '#f5efe6', isCrit);

  if (WORLD.bloodStains.length < 75) {
    WORLD.bloodStains.push({ x: e.x + fxRandom() * e.w, y: WORLD.FLOOR_Y, w: 8 + fxRandom() * 14 });
  }

  if (e.hp <= 0) finishEnemy(e, knockVx, weaponKind);
}

function finishEnemy(e, knockVx, weaponKind) {
  if (e.deathHandled) return;
  e.deathHandled = true;
  if (e.weapon) {
    const index = WORLD.droppedWeapons.indexOf(e.weapon);
    if (index >= 0) WORLD.droppedWeapons.splice(index, 1);
    e.weapon = null;
  }
  e.hp = 0;
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  const dir = Math.sign(knockVx) || player.facing;
  spawnParticles(cx, cy, '#9e1b28', 28, 340);

  if (weaponKind === 'greatsword' || weaponKind === 'daggers') {
    // МЕЧ / КИНЖАЛЫ -> РАЗРУБАНИЕ ТЕЛА ПОПОЛАМ (Верхняя половина и таз с ногами разлетаются!)
    WORLD.corpses.push({
      x: cx, y: e.y + 16,
      vx: dir * (240 + fxRandom() * 120), vy: -290,
      rot: 0, vrot: dir * 11,
      kind: 'upperBody', enemyType: e.type
    });
    WORLD.corpses.push({
      x: cx, y: e.y + e.h - 16,
      vx: -dir * 90, vy: -110,
      rot: 0, vrot: -dir * 5,
      kind: 'lowerLegs', enemyType: e.type
    });
  } else if (weaponKind === 'hammer') {
    // МОЛОТ -> РАЗМОЗЖЕНИЕ В КАШУ ИЗ КОСТЕЙ И ОСКОЛКОВ БРОНИ!
    sfx.boneSnap();
    spawnParticles(cx, cy, '#ede0c8', 20, 380);
    spawnParticles(cx, cy, '#d46a7e', 18, 320);
    WORLD.corpses.push({
      x: cx, y: e.y + 10,
      vx: dir * 420, vy: -340,
      rot: 0, vrot: dir * 18,
      kind: 'skull', enemyType: e.type
    });
  }

  const reward = e.type === 'boss' ? 120 : (e.type === 'warden' ? 25 : 12);
  player.souls += reward;
  addFloatText(cx, e.y - 20, `+${reward} пепла`, '#f6ce84');
  const heal = Math.min(player.maxHp - player.hp, player.vampOnKill);
  if (heal > 0) {
    player.hp += heal;
    addFloatText(player.x, player.y - 12, `+${heal}`, '#83dfa9');
  }
}

function breakBarrel(idx) {
  const b = WORLD.barrels[idx];
  sfx.woodBreak();
  spawnParticles(b.x + 12, b.y + 14, '#825836', 16, 260);
  const isHeal = Math.random() < 0.45;
  WORLD.lootOrbs.push({
    x: b.x + 12, y: b.y + 10,
    vx: (Math.random() - 0.5) * 140, vy: -220,
    type: isHeal ? 'hp' : 'soul',
    val: isHeal ? 20 : 15
  });
  WORLD.barrels.splice(idx, 1);
}

function triggerChainLightning(sourceEnemy, boltDmg) {
  const sx = sourceEnemy.x + sourceEnemy.w / 2, sy = sourceEnemy.y + sourceEnemy.h / 2;
  spawnLightningBolt(player.x + player.w / 2, player.y + 24, sx, sy);
  WORLD.enemies.forEach(other => {
    if (other !== sourceEnemy && other.hp > 0) {
      const ox = other.x + other.w / 2, oy = other.y + other.h / 2;
      if (Math.hypot(ox - sx, oy - sy) < 260 && hasLineOfSight(sx, sy, ox, oy)) {
        spawnLightningBolt(sx, sy, ox, oy);
        applyAnatomyDamage(other, boltDmg, Math.sign(ox - sx) * 180, false, 'greatsword');
      }
    }
  });
}

function hurtPlayer(dmg, knockVx, knockdown = false) {
  if (player.invuln > 0 || player.hp <= 0) return;
  player.hp = Math.max(0, player.hp - dmg);
  interruptAction();
  input.jumpBuffer = 0;
  player.invuln = 0.7;
  player.vx = knockVx;
  player.vy = knockdown ? -310 : -200;
  player.ledgeGrab = null;
  player.grounded = false;
  player.coyoteTimer = 0;
  player.grabCooldown = 0.35;
  if (knockdown) {
    player.knockdown = true;
    player.knockdownTimer = 0.65;
    addFloatText(player.x + player.w / 2, player.y - 24, 'Перекат • Рывок', '#ffbe42', true);
  }
  cam.shake = 13;
  sfx.impact(true);
  spawnParticles(player.x + player.w / 2, player.y + player.h / 2, '#d93848', 18, 260);
  addFloatText(player.x + player.w / 2, player.y - 10, `-${dmg}`, '#ff4d5e', true);
  feedback.pulse(110);

  if (player.hp <= 0) pendingRoom = 1;
}
