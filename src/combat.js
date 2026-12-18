// A roll cancels an unfinished swing. Parry and attack cannot both spend
// their cooldowns on one input tick. Cooldowns survive an interruption.
function interruptAction() {
  player.atkTimer = player.comboWindow = player.comboStep = player.parryWindow = 0;
  player.swing = null;
  player.pushOff = 0;
  player.rollBrake = player.skidTimer = player.landing = player.offBalanceTimer = player.flipAngle = 0;
  player.downSmash = player.isWallFlipping = player.climbing = player.variableJump = false;
  player.plungeStart = 0;
  input.attackBuffer = input.dashBuffer = input.parryBuffer = 0;
}

function startRoll() {
  interruptAction();
  Motion.start(player);
}

const PARRY_DURATION = .32;
const ATTACK_BUFFER = .115;

// Windup ends at the fifth interval of the 13-pose swing. The next
// interval sweeps the active edge. Durations are in simulation seconds.
const WEAPONS = {
  greatsword: {
    windup:.42, active:.044, reach:[81,78,86], high:[62,78,72], low:[10,14,5],
    duration:[.24,.24,.34], lunge:[165,165,290], pitch:1,
    stop:[.033,.033,.058], shake:[3.5,3.5,7], pulse:[14,14,27]
  },
  daggers: {
    windup:.35, active:.025, reach:[55,53,64], high:[50,63,58], low:[17,20,10],
    duration:[.16,.16,.34], lunge:[210,210,280], pitch:1.45,
    stop:[.016,.016,.033], shake:[2,2,4.5], pulse:[8,8,17]
  },
  hammer: {
    windup:.50, active:.058, reach:[80,78,86], high:[66,76,74], low:[5,9,0],
    duration:[.26,.26,.42], lunge:[142,142,350], pitch:.72,
    stop:[.05,.05,.075], shake:[6,6,9], pulse:[24,24,38]
  }
};

function newSwing() {
  return { touched:new Set(), connected:false, primary:false, chained:false };
}

function swingPhase(p) {
  const style=WEAPONS[p.weaponType];
  const progress=1-p.atkTimer/p.atkDuration;
  const end=style.windup+style.active/p.atkDuration;
  if (progress<style.windup) return (4.49/12)*progress/style.windup;
  if (progress<end) return (5+(progress-style.windup)/(end-style.windup))/12;
  return .5+.5*(progress-end)/(1-end);
}

function advanceSwing(dt) {
  const style=WEAPONS[player.weaponType];
  const elapsed=player.atkDuration*(1-style.windup)-player.atkTimer;
  if (elapsed<0) return;
  // Even a coarse step that straddles the entire window gets one sample.
  const last=elapsed+dt>=style.active;
  executeWeaponImpact(player.swing,last);
  if (last) player.swing=null;
}

function canParry() {
  // The last 75 ms of the follow-through can flow into a guard, but
  // never cancel the windup or erase a missed finisher's recovery.
  const ready = player.atkTimer <= 0 || player.atkHitChecked && player.atkTimer <= .075;
  return ready && !player.downSmash && !player.knockdown &&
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
    }
  }

  // Absorb the last two frames at 30 Hz. A newer action replaces a pending
  // defensive tap. Never turn a held key into repeated rolls or blocks.
  const grace = .07;
  input.dashBuffer = input.dashPressed ? grace : input.parryPressed || input.atkPressed ?
    0 : Math.max(0,input.dashBuffer-dt);
  input.parryBuffer = input.parryPressed ? grace : input.dashPressed || input.atkPressed ?
    0 : Math.max(0,input.parryBuffer-dt);
  // A guard tapped during the windup must not automatically follow a fast
  // dagger hit. Late inputs can chain once the weapon has made contact.
  if (player.swing && !player.swing.connected) input.parryBuffer = 0;
  if (input.dashBuffer > 0 && player.dashCd <= 0 && player.dashTimer <= 0) startRoll();
  input.dashPressed = false;
  input.parryPressed = false;
  if (player.dashTimer > 0) {
    Motion.propel(player, dt);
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
    if (player.swing && !player.atkHitChecked && !player.downSmash) advanceSwing(dt);
    if (!player.atkTimer && player.comboStep===3) player.comboStep=0;
  }

  const free = player.atkTimer <= 0 && !player.downSmash && !player.knockdown && player.offBalanceTimer <= 0;
  if (player.knockdown || player.downSmash || player.offBalanceTimer>0) input.parryBuffer=0;
  if (input.parryBuffer > 0 && canParry()) {
    input.dashBuffer = input.parryBuffer = 0;
    player.atkTimer = 0;
    if (player.comboStep===3) player.comboStep=0;
    player.parryWindow = PARRY_DURATION;
    player.parryCd = player.parryCdMax;
    player.rollBrake = player.skidTimer = player.landing = 0;
    if (input.x) player.facing = Math.sign(input.x);
    player.vx *= 0.2;
    sfx.slash(1);
  }
  // Keep a single early tap near the end of a swing, never auto-repeat.
  input.attackBuffer = input.atkPressed ? ATTACK_BUFFER : Math.max(0, input.attackBuffer - dt);
  input.atkPressed = false;
  // Let a late counter use the normal attack buffer without shortening
  // the guard. A simultaneous press is discarded, never auto-replayed.
  if (player.knockdown || player.parryWindow > ATTACK_BUFFER || player.downSmash) input.attackBuffer = 0;
  if (free && player.parryWindow <= 0 && input.attackBuffer > 0 && player.atkCd <= 0) {
    input.attackBuffer = input.parryBuffer = input.dashBuffer = 0;
    startAttackSwing();
  }
}

function startAttackSwing() {
  player.swing=null;
  if (input.x) player.facing = Math.sign(input.x);
  player.rollBrake = player.skidTimer = player.landing = 0;
  if (!player.grounded && input.y > 0.4) {
    player.atkHitChecked = true;
    player.comboWindow = player.comboStep = 0;
    player.downSmash = true;
    player.plungeStart = player.y+player.h;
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
  const style = WEAPONS[player.weaponType];
  const step=player.comboStep-1;
  player.swing=newSwing();
  player.atkDuration = style.duration[step] * player.atkSpeedMult;
  player.atkTimer = player.atkDuration;
  player.atkHitChecked = false;
  player.atkCd = (isFinisher ? 0.58 : (player.comboStep === 2 ? 0.30 : 0.26)) * player.atkSpeedMult;
  player.atkCdMax = player.atkCd;
  player.comboWindow = isFinisher ? 0 : 0.78;

  player.vx = player.facing * style.lunge[step];
  sfx.slash(player.comboStep, style.pitch, player.atkDuration*style.windup);
}

function attackReach(p) {
  return WEAPONS[p.weaponType].reach[(p.comboStep || 1)-1] + p.rangeBonus;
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

function executeWeaponImpact(swing=newSwing(), last=true) {
  player.atkHitChecked = last;
  const isFinisher = player.comboStep === 3;
  const isHammer = player.weaponType === 'hammer';
  const isDaggers = player.weaponType === 'daggers';

  const reach = attackReach(player);
  const pxCenter = player.x + player.w / 2;
  const pyCenter = player.y + player.h / 2;
  const hitX = player.facing === 1 ? pxCenter : pxCenter - reach;
  const style = WEAPONS[player.weaponType];
  const step = (player.comboStep || 1)-1;
  const hitY = player.y + player.h - style.high[step];
  const hitW = reach;
  const hitH = style.high[step]-style.low[step];
  // Clip the corners of the sweep to the leading edge of the painted arc.
  // A box directly underneath the feet or beyond the tip cannot be hit.
  const reaches = b => {
    if (!rectOverlap(hitX,hitY,hitW,hitH,b.x,b.y,b.w,b.h)) return false;
    const x=pxCenter+player.facing*6, y=player.y+player.h-33;
    const dx=Math.max(0,b.x-x,x-b.x-b.w);
    const dy=Math.max(0,b.y-y,y-b.y-b.h);
    return dx*dx+dy*dy <= (reach-6)**2;
  };

  let hitAnything = false;

  for (const chain of WORLD.chains) {
    if (swing.touched.has(chain)) continue;
    let touched = false;
    for (let i=1; i<chain.nodes.length; i++) {
      const n = chain.nodes[i];
      if (n.x < hitX || n.x > hitX + hitW || n.y < hitY - 6 || n.y > hitY + hitH ||
          !hasLineOfSight(pxCenter, pyCenter, n.x, n.y)) continue;
      n.vx = player.facing * 250;
      touched = true;
    }
    if (touched) {
      swing.touched.add(chain);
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
    if (reaches(b) &&
        hasLineOfSight(pxCenter, pyCenter, b.x + b.w / 2, b.y + b.h / 2)) {
      hitAnything = true;
      breakBarrel(i);
    }
  }

  // Resolve contacts from the hilt outwards, independent of spawn order.
  // Keep the world's AI/render order intact and recheck life after procs.
  const hits = WORLD.enemies.filter(e => e.hp > 0 && !swing.touched.has(e) && reaches(e) &&
    hasLineOfSight(pxCenter, pyCenter, e.x + e.w/2, e.y + e.h/2));
  const distance = e => Math.hypot(e.x + e.w/2 - pxCenter, e.y + e.h/2 - pyCenter);
  hits.sort((a,b) => distance(a) - distance(b));
  for (const e of hits) {
    if (e.hp <= 0) continue;
    swing.touched.add(e);
    const exCenter = e.x + e.w / 2, eyCenter = e.y + e.h / 2;
    hitAnything = true;
    const contact = Math.max(6, Math.min(reach-2, (exCenter-pxCenter)*player.facing-e.w*.32));
    const contactY = Math.max(e.y+2, Math.min(e.y+e.h-2,pyCenter+(step===1 ? -10 : 3)));
    strikeSparks(pxCenter+contact*player.facing, contactY, player.facing, player.weaponType);
    const stunnedBonus = (e.state === 'stunned' || e.legBroken) ? 1.6 : 1.0;
    const isCrit = isFinisher || e.state === 'stunned' || Math.random() < player.critChance;
    const dmg = Math.round(player.dmg * (isFinisher ? 1.5 : 1.0) * (isCrit ? 1.65 : 1.0) * stunnedBonus);

    // Локальная точка раны на теле врага
    const relX = (fxRandom() - 0.5) * (e.w * 0.45);
    const relY = player.comboStep === 1 ? 6 : (player.comboStep === 2 ? -10 : 12);
    if (e.wounds.length < 6) {
      e.wounds.push({ rx: relX, ry: relY, type: isHammer ? 'crush' : 'cut' });
    }

    if (isHammer) {
      const knockForce = isFinisher ? 560 : 340;
      applyAnatomyDamage(e, dmg, player.facing * knockForce, isCrit, 'hammer');

      if (e.hp > 0 && !e.legBroken && e.type !== 'wraith' && e.type !== 'boss' && (isFinisher || e.hp < e.maxHp * 0.6)) {
        e.legBroken = true;
        sfx.boneSnap();
        addFloatText(exCenter, e.y - 22, 'Перелом', '#ff9d2e', true);
        WORLD.corpses.push({
          x: exCenter, y: e.y + e.h - 10,
          vx: player.facing * 260, vy: -190,
          rot: 0, vrot: 12,
          kind: 'leg', enemyType: e.type
        });
      }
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
      applyAnatomyDamage(e, dmg, player.facing * 140, isCrit, 'daggers');
      e.bleedTimer = Relics.rules.daggers.bleed;
      if (e.hp > 0 && !e.gutsSpilled && e.type !== 'wraith' && (isCrit || e.hp < e.maxHp * 0.55)) {
        spillEnemyGuts(e);
      }
    } else {
      applyAnatomyDamage(e, dmg, player.facing * (isFinisher ? 340 : 210), isCrit, 'greatsword');
      if (e.hp > 0 && !e.gutsSpilled && e.type !== 'wraith' && player.comboStep === 1 && e.hp < e.maxHp * 0.5) {
        spillEnemyGuts(e);
      }
    }

    RelicCombat.melee(e,!swing.primary,player.comboStep);
    swing.primary = true;
    if (!swing.chained && player.chainLightning && (isFinisher || e.state === 'stunned')) {
      swing.chained = true;
      triggerChainLightning(e, Math.round(dmg * 0.65));
    }
  }

  if (hitAnything && !swing.connected) {
    swing.connected = true;
    hitstopTimer = style.stop[step];
    cam.shake = style.shake[step];
    feedback.pulse(style.pulse[step]);
    // Load the striking foot. Do not reverse the player's motion on a hit.
    player.vx *= isHammer ? .15 : isDaggers ? .86 : .50;
  } else if (last && !swing.connected && isFinisher && !isDaggers && !player.noOverswing && player.grounded) {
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
  if (e.hp <= 0 || !inPlay() || !WORLD.enemies.includes(e)) return;
  e.hp -= dmg;
  e.alert = true;
  e.vx = e.type === 'boss' ? knockVx * 0.35 : knockVx;
  e.vy = weaponKind === 'hammer' ? -220 : (e.type === 'boss' ? -50 : -125);
  e.landingX = null;
  e.flashTimer = 0.11;
  if (e.state !== 'stunned' && e.type !== 'boss') {
    e.state = 'stagger';
    e.timer = e.staggerDuration = weaponKind === 'hammer' ? 0.42 : 0.25;
  }

  sfx.impact(weaponKind === 'hammer' || isCrit,weaponKind);
  spawnParticles(e.x + e.w / 2, e.y + e.h / 2, '#e03448', isCrit ? 8 : 4, 210);
  addFloatText(e.x + e.w / 2, e.y - 8, isCrit ? `${dmg}!` : `${dmg}`, isCrit ? '#ffbe42' : '#f5efe6', isCrit);

  if (WORLD.bloodStains.length < 75) {
    WORLD.bloodStains.push({ x: e.x + fxRandom() * e.w, y: WORLD.FLOOR_Y, w: 8 + fxRandom() * 14 });
  }

  if (e.hp <= 0) finishEnemy(e, knockVx, weaponKind);
}

function finishEnemy(e, knockVx, weaponKind, source) {
  if (e.deathHandled || !inPlay() || !WORLD.enemies.includes(e)) return;
  e.deathHandled = true;
  // A boss is the sole source of hostile ground waves in its arena.
  // Retire them on the lethal tick, before props can resolve another hit.
  if (e.type === 'boss') WORLD.shockwaves.length = 0;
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
  attempts.earn(reward,e.type);
  addFloatText(cx, e.y - 20, `+${reward} пепла`, '#f6ce84');
  RelicCombat.killed(e,source);
  if (WORLD.enemies.every(enemy=>enemy.deathHandled)) attempts.confirm();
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
  if (player.links.winter) RelicCombat.chill(sourceEnemy);
  WORLD.enemies.forEach(other => {
    if (other !== sourceEnemy && other.hp > 0) {
      const ox = other.x + other.w / 2, oy = other.y + other.h / 2;
      if (Math.hypot(ox - sx, oy - sy) < Relics.rules.shock.reach && hasLineOfSight(sx, sy, ox, oy)) {
        spawnLightningBolt(sx, sy, ox, oy);
        applyAnatomyDamage(other, boltDmg, Math.sign(ox - sx) * 180, false, 'greatsword');
        if (player.links.winter) RelicCombat.chill(other);
      }
    }
  });
}

function hurtPlayer(dmg, knockVx, knockdown = false) {
  if (!inPlay() || player.invuln > 0 || player.hp <= 0) return;
  dmg=RelicCombat.absorb(dmg);
  if (!dmg) return;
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

  if (player.hp <= 0) endAttempt();
}
