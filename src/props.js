// Thrown objects store their center for drawing. Convert to a small
// collision box in place, then return to center coordinates.
function stepLoose(obj, radius, bounce, dt) {
  if (obj.grounded && !obj.vx && !obj.vy) return;
  obj.x -= radius;
  obj.y -= radius;
  obj.w = obj.h = radius * 2;
  obj.vy = Math.min(850, obj.vy + Physics.GRAVITY * dt);
  if (Physics.moveX(obj, obj.vx * dt, WORLD.platforms)) obj.vx *= -0.45;
  const impact = obj.vy;
  const surface = Physics.moveY(obj, obj.vy * dt, WORLD.platforms);
  obj.grounded = !!surface && impact * bounce < 54;
  if (obj.grounded) obj.vx = Physics.approach(obj.vx, 0, 920 * dt);
  else if (surface) {
    obj.vy = -impact * bounce;
    obj.vx *= 0.74;
  }
  obj.x += radius;
  obj.y += radius;
}

// A sleeping chain has no spring cost. When displaced, predict the free
// motion, share the length error, then pin each link to its parent.
function advanceChain(ch, dt, px, py) {
  const links = ch.nodes;
  const touching = Math.abs(player.vx) > 60 && Math.abs(ch.anchorX-px) < links.length*12 + 24 &&
    Math.abs(ch.anchorY-py) < links.length*12 + 34;
  if (!ch.awake && !touching) return;
  for (let i=1; i<links.length; i++) {
    const n = links[i];
    if (touching && Math.abs(n.x-px) < 24 && Math.abs(n.y-py) < 34) n.vx += player.vx * 6 * dt;
    n.oldX = n.x;
    n.oldY = n.y;
    n.x += n.vx * dt;
    n.y += (n.vy + GRAVITY * dt) * dt;
  }
  let energy = 0;
  const decay = Math.exp(-2.3 * dt);
  for (let pass=0; pass<4; pass++) {
    const pin = pass === 3;
    for (let i=1; i<links.length; i++) {
      const a = links[i-1], b = links[i];
      const dx = b.x-a.x, dy = b.y-a.y;
      const distance = Math.hypot(dx, dy);
      const share = pin || i===1 ? 1 : .5;
      if (distance < 1e-6) {
        b.y = a.y+12;
      } else {
        const d = (1 - 12/distance) * share;
        b.x -= dx*d; b.y -= dy*d;
        if (share < 1) { a.x += dx*d; a.y += dy*d; }
      }
      if (pin) {
        b.vx = (b.x-b.oldX) * decay / dt;
        b.vy = (b.y-b.oldY) * decay / dt;
        energy += Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.x-ch.anchorX);
      }
    }
  }
  ch.awake = energy > 1;
  if (!ch.awake) {
    for(let i=1; i<links.length; i++) {
      const n = links[i];
      n.x = ch.anchorX; n.y = ch.anchorY+i*12; n.vx = n.vy = 0;
    }
  }
}

function updateProps(dt, pxCenter, pyCenter) {
  for (const chain of WORLD.chains) advanceChain(chain, dt, pxCenter, pyCenter);

  // 2. Люстры
  WORLD.chandeliers.forEach(c => {
    if (c.state === 'falling') {
      c.vy += GRAVITY * 1.15 * dt;
      c.y += c.vy * dt;
      if (c.y >= WORLD.FLOOR_Y - 12) {
        c.y = WORLD.FLOOR_Y - 12;
        c.state = 'crashed';
        cam.shake = 15;
        sfx.impact(true); sfx.thunder();
        spawnParticles(c.x, c.y, '#ffae38', 36, 380);
        WORLD.enemies.forEach(e => {
          if (Math.abs((e.x + e.w / 2) - c.x) < 135 && e.y + e.h > c.y - 125 &&
              hasLineOfSight(c.x, c.y, e.x + e.w / 2, e.y + e.h / 2)) {
            applyAnatomyDamage(e, 190, Math.sign((e.x + e.w / 2) - c.x) * 420, true, 'hammer');
          }
        });
      }
    }
  });

  for (let i = WORLD.corpses.length - 1; i >= 0; i--) {
    const c = WORLD.corpses[i];
    c.life = (c.life ?? 4) - dt;
    if (c.life <= 0) {
      WORLD.corpses.splice(i, 1);
      continue;
    }
    stepLoose(c, 6, 0.33, dt);
    c.rot += c.vrot * dt;
    if (c.grounded) c.vrot = 0;
  }

  for (const dw of WORLD.droppedWeapons) {
    stepLoose(dw, 5, 0.18, dt);
    if (!dw.grounded) dw.rot += dt * 14;
    else dw.rot = 0;
  }

  // 5. Лут
  for (let i = WORLD.lootOrbs.length - 1; i >= 0; i--) {
    const orb = WORLD.lootOrbs[i];
    const dist = Math.hypot(pxCenter - orb.x, pyCenter - orb.y);
    const attracted = dist < 110 && hasLineOfSight(pxCenter, pyCenter, orb.x, orb.y);
    if (attracted) {
      const factor = 1 - Math.exp(-12 * dt);
      orb.x += (pxCenter - orb.x) * factor;
      orb.y += (pyCenter - orb.y) * factor;
      orb.vx = orb.vy = 0;
      orb.grounded = false;
    } else stepLoose(orb, 6, 0.4, dt);
    if (attracted && dist < 26) {
      if (orb.type === 'hp') {
        const heal = Math.min(player.maxHp - player.hp, orb.val);
        player.hp += heal;
        addFloatText(player.x, player.y - 14, heal ? `+${heal} здоровья` : 'Полное здоровье', '#68e09c', true);
      } else {
        player.souls += orb.val;
        addFloatText(player.x, player.y - 14, `+${orb.val} пепла`, '#f2d899');
      }
      sfx.pickup();
      WORLD.lootOrbs.splice(i, 1);
    }
  }

  // 6. Ударные волны Босса
  for (let i = WORLD.shockwaves.length - 1; i >= 0; i--) {
    const sw = WORLD.shockwaves[i];
    const nextX = sw.x + sw.vx * dt;
    if (!hasLineOfSight(sw.x, WORLD.FLOOR_Y - 6, nextX, WORLD.FLOOR_Y - 6)) {
      WORLD.shockwaves.splice(i, 1);
      continue;
    }
    sw.x = nextX;
    sw.life -= dt;
    if (fxRandom() < dt * 48) spawnParticles(sw.x, WORLD.FLOOR_Y - 4, '#ffae38', 1, 60, 200);
    if (Math.abs(sw.x - pxCenter) < 22 && player.y + player.h >= WORLD.FLOOR_Y - 14) {
      hurtPlayer(20, Math.sign(sw.vx) * 320, true);
      if (pendingRoom !== null) return;
      sw.life = 0;
    }
    if (sw.life <= 0) WORLD.shockwaves.splice(i, 1);
  }
}

function updateEffects(dt) {
  // 9. Частицы и молнии
  for (let i = WORLD.particles.length - 1; i >= 0; i--) {
    const pt = WORLD.particles[i];
    pt.vy += pt.gravity * dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
    if (pt.life <= 0) WORLD.particles.splice(i, 1);
  }
  for (let i = WORLD.lightningBolts.length - 1; i >= 0; i--) {
    WORLD.lightningBolts[i].life -= dt;
    if (WORLD.lightningBolts[i].life <= 0) WORLD.lightningBolts.splice(i, 1);
  }
  for (let i = WORLD.floatTexts.length - 1; i >= 0; i--) {
    const ft = WORLD.floatTexts[i];
    ft.y += ft.vy * dt; ft.life -= dt;
    if (ft.life <= 0) WORLD.floatTexts.splice(i, 1);
  }
}
