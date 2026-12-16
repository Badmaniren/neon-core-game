// src/game.js — 14-суставная биомеханика, честная коллизия клинка, расчленёнка, кишки, занос и сальто

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let W = window.innerWidth, H = window.innerHeight;
function resize() {
  // Keep the pixel grid stable and bound the mobile fill rate.
  W = Math.max(1, Math.min(1120, Math.round(window.innerWidth * VIEW_H / Math.max(1, window.innerHeight))));
  H = VIEW_H;
  canvas.width = W; canvas.height = H;
  ctx.imageSmoothingEnabled = false;
}
window.addEventListener('resize', resize);

// Приближенная камера (VIEW_H = 390), чтобы все суставы, кисти, раны и стопы были крупными и чёткими!
const VIEW_H = 390;
resize();
const GRAVITY = Physics.GRAVITY;
let hitstopTimer = 0;
const cam = { x: 0, y: 0, shake: 0 };

// =====================================================
// 2. ИГРОК (КРУПНЫЙ 14-СУСТАВНЫЙ СКЕЛЕТ, САЛЬТО, ЗАНОС)
// =====================================================
const newRun = () => ({
  noOverswing: false,
  weaponType: 'greatsword', // 'greatsword' | 'daggers' | 'hammer'
  moveSpeed: 310,
  hp: 100, maxHp: 100,
  dmg: 28,
  critChance: 0.15,
  vampOnKill: 0,
  rangeBonus: 0,
  chainLightning: false,
  swordColor: '#dce6ff',
  atkSpeedMult: 1.0,
  souls: 0,
  relics: []
});

const newPlayerState = () => ({
  x: 120, y: 350, w: 32, h: 64, // Крупный детализированный рост!
  vx: 0, vy: 0,
  facing: 1,
  grounded: true,
  coyoteTimer: 0,
  wallDir: 0,
  ledgeGrab: null,
  grabCooldown: 0,
  climbing: false,
  variableJump: false,
  skidTimer: 0,         // Тормозной путь по инерции!
  skidDir: 0,
  offBalanceTimer: 0,   // Перевес тяжёлого оружия при промахе
  knockdown: false,
  knockdownTimer: 0,
  comboStep: 0,
  comboWindow: 0,
  atkTimer: 0,
  atkDuration: 0.28,
  atkHitChecked: false, // Флаг момента удара клинком в середине замаха
  atkCd: 0,
  atkCdMax: 0.3,
  downSmash: false,
  dashTimer: 0,
  dashDuration: 0.22,
  recoveryRoll: false,
  dashCd: 0,
  dashCdMax: 0.62,
  parryWindow: 0,
  parryCd: 0,
  parryCdMax: 0.58,
  invuln: 0,
  // Кинематика суставов
  stepPhase: 0,
  lastStepSign: 1,
  torsoLean: 0,
  squashY: 1.0,
  flipAngle: 0,         // Угол сальто при отскоке от стены или кувырке!
  isWallFlipping: false,// Настоящее сальто назад с группировкой при Wall-Jump!
  trail: []
});

const player = { ...newRun(), ...newPlayerState() };
let pendingRoom = null;
let interaction = null;

function rectOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

// =====================================================
const relicModal = document.getElementById('relic-modal');
const cardsContainer = document.getElementById('cards-container');
let pausedForModal = false;
let paused = false;

function pauseGame(value = !paused) {
  Controls.clear();
  if (pausedForModal || value === paused) return;
  paused = value;
  document.getElementById('pause-modal').hidden = !paused;
  if (paused) document.getElementById('btn-resume').focus();
  accumulator = 0;
  prev = performance.now();
}

function openRelicModal() {
  Controls.clear();
  pausedForModal = true;
  cardsContainer.innerHTML = '';
  const pool = RELIC_POOL.filter(rel => !rel.available || rel.available(player));
  const shuffled = [];
  while (shuffled.length < 3 && pool.length) {
    shuffled.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  shuffled.forEach(rel => {
    const card = document.createElement('button');
    card.className = 'relic-card';
    card.innerHTML = `<h4>${rel.name}</h4><p>${rel.desc}</p>`;
    card.onclick = () => {
      if (!pausedForModal || WORLD.shrine.used || card.parentNode !== cardsContainer) return;
      rel.apply(player);
      player.relics.push(rel.name);
      WORLD.shrine.used = true;
      pausedForModal = false;
      relicModal.style.display = 'none';
      spawnParticles(WORLD.shrine.x, WORLD.shrine.y - 30, '#c4a46c', 25, 260);
      updateHUD();
    };
    cardsContainer.appendChild(card);
  });
  relicModal.style.display = 'flex';
  cardsContainer.children[0].focus();
}

// =====================================================
// 4. ФИЗИКА ДВИЖЕНИЯ: НАСТОЯЩИЙ ТОРМОЗНОЙ ПУТЬ, САЛЬТО И LEDGE-GRAB
// =====================================================
function update(dt) {
  if (pendingRoom !== null || pausedForModal || paused) return;
  if (hitstopTimer > 0) { hitstopTimer -= dt; return; }
  simulationTime += dt;

  if (input.jumpBuffer > 0) input.jumpBuffer -= dt;
  if (player.coyoteTimer > 0) player.coyoteTimer -= dt;
  if (player.grabCooldown > 0) player.grabCooldown -= dt;
  if (player.atkCd > 0) player.atkCd -= dt;
  if (player.comboWindow > 0) {
    player.comboWindow -= dt;
    if (player.comboWindow <= 0) player.comboStep = 0;
  }
  if (player.dashTimer > 0) {
    player.dashTimer -= dt;
    if (player.dashTimer <= 0) {
      player.recoveryRoll = false;
      // Do not carry the full roll impulse into walking or air control.
      player.vx = Math.sign(player.vx) * Math.min(Math.abs(player.vx), player.moveSpeed * Math.abs(input.x));
      player.flipAngle = 0;
    }
  }
  if (player.dashCd > 0) player.dashCd -= dt;
  if (player.parryWindow > 0) player.parryWindow -= dt;
  if (player.parryCd > 0) player.parryCd -= dt;
  if (player.invuln > 0) player.invuln -= dt;
  if (player.skidTimer > 0) player.skidTimer -= dt;
  if (player.offBalanceTimer > 0) player.offBalanceTimer -= dt;

  player.squashY += (1.0 - player.squashY) * Math.min(1, dt * 16);

  // А) ВИС НА УСТУПЕ (LEDGE GRAB) — РУКИ ЧЁТКО ЛЕЖАТ НА УГЛУ КАМНЯ!
  if (player.ledgeGrab) {
    player.vx = 0; player.vy = 0;
    player.x = player.ledgeGrab.x;
    player.y = player.ledgeGrab.y;
    player.isWallFlipping = false;
    if (input.y > 0.45 || input.dashPressed) {
      player.ledgeGrab = null;
      player.grabCooldown = 0.35;
    } else if (input.jumpBuffer > 0 || input.y < -0.4) {
      player.vy = -540;
      player.vx = player.ledgeGrab.dir * 210;
      player.climbing = true;
      player.isWallFlipping = true;
      player.flipAngle = 0;
      player.ledgeGrab = null;
      player.grabCooldown = 0.35;
      sfx.jump();
    }
    input.jumpBuffer = input.attackBuffer = 0;
    input.dashPressed = input.atkPressed = input.parryPressed = false;
    updateWorldEntities(dt);
    return;
  }

  updateActions(dt);

  // Short, cancellable braking on a grounded reversal. Releasing the
  // stick never accelerates the player in the opposite direction.
  if (player.dashTimer <= 0) {
    if (player.atkTimer > 0 || player.offBalanceTimer > 0 || player.knockdown || player.parryWindow > 0) {
      player.vx *= Math.exp(-4 * dt);
    } else {
      const dir = Math.sign(input.x);
      const reversing = dir && player.grounded && player.vx * dir < 0;
      if (!reversing) player.skidTimer = 0;
      if (reversing && player.skidTimer <= 0 && Math.abs(player.vx) > 215) {
        player.skidTimer = 0.13;
        player.skidDir = -dir;
        sfx.step();
        spawnParticles(player.x + player.w / 2, player.y + player.h, '#baa483', 6, 95, 260);
      }
      if (dir && player.skidTimer <= 0 && !player.isWallFlipping) player.facing = dir;
      const accel = player.grounded ? (reversing ? 2450 : dir ? 1550 : 2050) : (dir ? 930 : 300);
      player.vx = Physics.approach(player.vx, player.moveSpeed * input.x, accel * dt);
    }
  }

  // Наклон корпуса от ускорения и заноса
  if (player.offBalanceTimer > 0) {
    player.torsoLean += (0.58 - player.torsoLean) * dt * 18;
  } else if (player.skidTimer > 0) {
    player.torsoLean += (-0.42 - player.torsoLean) * dt * 22;
  } else {
    const targetLean = (Math.abs(player.vx) / player.moveSpeed) * 0.22;
    player.torsoLean += (targetLean - player.torsoLean) * Math.min(1, dt * 14);
  }

  // 5. Гравитация и Wall-Slide
  if (player.dashTimer <= 0 || player.recoveryRoll) {
    let g = GRAVITY;
    if (player.vy < 0 && player.variableJump && !input.jumpHeld) g *= 2.3;
    if (player.vy > 0) g *= 1.22;
    player.vy = Math.min(920, player.vy + g * dt);

    if (player.vy >= 0) player.variableJump = player.climbing = false;
    if (input.y <= 0 && !player.downSmash && !player.knockdown && player.grabCooldown <= 0 && player.wallDir !== 0 && !player.grounded && player.vy > 95 && Math.sign(input.x) === player.wallDir) {
      player.vy = 95;
      player.isWallFlipping = false;
      if (Math.random() < 0.4) spawnParticles(player.x + (player.wallDir > 0 ? player.w : 0), player.y + 24, '#7b849b', 1, 40, 120);
    }
  }

  // 6. Прыжок + САЛЬТО С ГРУППИРОВКОЙ ПРИ ОТСКОКЕ ОТ СТЕНЫ!
  if (input.jumpBuffer > 0 && player.dashTimer <= 0 && !player.downSmash && !player.knockdown && player.offBalanceTimer <= 0) {
    if (player.grounded || player.coyoteTimer > 0) {
      player.vy = -Physics.JUMP_SPEED;
      player.variableJump = true;
      player.grounded = false;
      player.coyoteTimer = 0;
      player.skidTimer = 0;
      input.jumpBuffer = 0;
      player.squashY = 1.24;
      sfx.jump();
      spawnParticles(player.x + player.w / 2, player.y + player.h, '#9296a0', 8, 130, 200);
    } else if (player.grabCooldown <= 0 && player.wallDir !== 0 && !player.grounded) {
      player.grabCooldown = 0.25;
      // ОТСКОК ОТ СТЕНЫ С ЗАКРУТКОЙ В САЛЬТО НАЗАД!
      player.vy = -555;
      player.variableJump = true;
      player.vx = -player.wallDir * 410;
      player.facing = -player.wallDir;
      player.wallDir = 0;
      player.isWallFlipping = true;
      player.flipAngle = 0;
      input.jumpBuffer = 0;
      sfx.jump();
      spawnParticles(player.x + player.w / 2, player.y + player.h / 2, '#c4a46c', 12, 180, 200);
    }
  }

  const wasGrounded = player.grounded;
  const oldX = player.x;
  player.wallDir = Physics.moveX(player, player.vx * dt, WORLD.platforms);
  if (player.wallDir) {
    if (!player.climbing) player.vx = 0;
    player.skidTimer = 0;
  }
  const impactVy = player.vy;
  const dropping = input.y > 0 && !player.downSmash && !player.knockdown && player.dashTimer <= 0;
  const support = Physics.moveY(player, player.vy * dt, WORLD.platforms, dropping);
  player.grounded = Boolean(support);
  if (support) {
    landOn(support.y, impactVy);
  } else if (wasGrounded && dropping) {
    player.coyoteTimer = 0;
    player.grabCooldown = 0.23;
  }

  const dir = Math.sign(input.x);
  if (dir && input.y <= 0 && !player.grounded && player.vy > 0 && player.vx * dir >= 0 &&
      player.grabCooldown <= 0 && player.dashTimer <= 0 && !player.knockdown &&
      !player.downSmash && player.atkTimer <= 0 && player.offBalanceTimer <= 0) {
    const grab = Physics.ledge(player, dir, WORLD.platforms);
    if (grab) {
      player.ledgeGrab = grab;
      player.x = grab.x;
      player.y = grab.y;
      player.facing = dir;
      player.vx = player.vy = player.wallDir = player.coyoteTimer = 0;
      player.isWallFlipping = false;
      player.flipAngle = 0;
      sfx.step();
    }
  }

  // Drive footsteps from distance travelled, not acceleration into a wall.
  if (player.grounded && player.dashTimer <= 0 && player.skidTimer <= 0 && Math.abs(player.vx) > 20) {
    player.stepPhase += Math.abs(player.x - oldX) * 0.063;
    const curSign = Math.sin(player.stepPhase) >= 0 ? 1 : -1;
    if (curSign !== player.lastStepSign) {
      player.lastStepSign = curSign;
      sfx.step();
      spawnParticles(player.x + player.w / 2, player.y + player.h, '#5c6478', 2, 55, 180);
    }
  }

  function landOn(surfaceY, vyBefore) {
    player.variableJump = player.climbing = false;
    player.isWallFlipping = false;
    if (player.dashTimer <= 0) player.flipAngle = 0;
    if (vyBefore > 220) {
      player.squashY = Math.max(0.7, 1.0 - (vyBefore / 1600));
      sfx.step();
      spawnParticles(player.x + player.w / 2, surfaceY, '#7b849b', 6, 110, 220);
    }
    if (player.downSmash) {
      player.downSmash = false;
      player.squashY = 0.62;
      cam.shake = 12;
      sfx.goreHit(true);
      spawnParticles(player.x + player.w / 2, surfaceY, '#e05364', 26, 350);
      WORLD.enemies.forEach(e => {
        if (Math.abs((e.x + e.w / 2) - (player.x + player.w / 2)) < 155 && Math.abs((e.y + e.h) - surfaceY) < 65 &&
            hasLineOfSight(player.x + player.w / 2, player.y + 20, e.x + e.w / 2, e.y + 20)) {
          applyAnatomyDamage(e, Math.round(player.dmg * 1.65), Math.sign(e.x - player.x) * 340, true, player.weaponType);
        }
      });
    }
    player.coyoteTimer = 0.13;
  }

  updateWorldEntities(dt);
}

// =====================================================
// 5. ОБНОВЛЕНИЕ МИРА, ОТРУБЛЕННЫХ ЧАСТЕЙ ТЕЛ И ВЫБИТОГО ОРУЖИЯ
// =====================================================
function updateWorldEntities(dt) {
  const pxCenter = player.x + player.w / 2;
  const pyCenter = player.y + player.h / 2;

  for (let i = player.trail.length - 1; i >= 0; i--) {
    player.trail[i].life -= dt;
    if (player.trail[i].life <= 0) player.trail.splice(i, 1);
  }
  if (player.dashTimer > 0 && (!player.trail.length || player.trail.at(-1).life <= .085)) {
    player.trail.push({ x: pxCenter, y: player.y + player.h, angle: player.flipAngle, facing: player.facing, life: .12 });
  }

  updateProps(dt, pxCenter, pyCenter);
  if (pendingRoom !== null) return;
  updateEnemies(dt, pxCenter, pyCenter);
  if (pendingRoom !== null) return;

  // Алтарь и врата
  const nearShrine = WORLD.shrine && !WORLD.shrine.used && Math.hypot(pxCenter - WORLD.shrine.x, (player.y + player.h) - WORLD.shrine.y) < 75;
  const nearPortal = WORLD.portal && WORLD.enemies.length === 0 && Math.hypot(pxCenter - WORLD.portal.x, (player.y + player.h) - WORLD.portal.y) < 85;

  interaction = nearShrine ? 'shrine' : nearPortal ? 'portal' : null;
  if (interaction) {
    if (input.usePressed) {
      input.usePressed = false;
      if (nearShrine) openRelicModal();
      else if (nearPortal) {
        pendingRoom = WORLD.roomIndex + 1;
        return;
      }
    }
  } else {
    input.usePressed = false;
  }

  updateEffects(dt);

  // Камера
  const scale = H / VIEW_H;
  const viewW = W / scale;
  const look = Math.max(-48, Math.min(48, player.vx * 0.16));
  const margin = Math.min(115, viewW * 0.18);
  const targetCamX = Math.max(-margin, Math.min(WORLD.roomWidth - viewW + margin, pxCenter + look - viewW / 2));
  const targetCamY = Math.min(WORLD.FLOOR_Y - VIEW_H + 55, player.y - VIEW_H * 0.54);
  cam.x += (targetCamX - cam.x) * Math.min(1, dt * 8);
  cam.y += (targetCamY - cam.y) * Math.min(1, dt * 7);
  if (cam.shake > 0) cam.shake = Math.max(0, cam.shake - dt * 28);

}

function enterRoom(number) {
  pendingRoom = null;
  if (number === 1) {
    Object.assign(player, newRun());
    Controls.clear();
  }
  Object.assign(player, newPlayerState());
  input.jumpBuffer = input.attackBuffer = 0;
  input.atkPressed = input.dashPressed = input.parryPressed = input.usePressed = false;
  hitstopTimer = 0;
  pausedForModal = false;
  relicModal.style.display = 'none';
  cardsContainer.innerHTML = '';
  interaction = null;
  generateRoom(number, player);
  cam.x = -Math.min(115, W / H * VIEW_H * 0.18);
  cam.y = WORLD.FLOOR_Y - VIEW_H + 55;
  cam.shake = 0;
  updateHUD();
}

function updateHUD() {
  const useBtn = document.getElementById('btn-use');
  useBtn.style.display = interaction ? 'flex' : 'none';
  useBtn.textContent = interaction === 'shrine' ? 'ДАР' : 'ВРАТА';
  const pct = Math.max(0, (player.hp / player.maxHp) * 100);
  document.getElementById('hp-Fill').style.width = `${pct}%`;
  document.getElementById('hp-Lag').style.width = `${pct}%`;
  document.getElementById('hp-txt').textContent = `${Math.max(0, Math.ceil(player.hp))} / ${player.maxHp}`;
  document.getElementById('atk-txt').textContent = `УРОН: ${player.dmg}`;
  document.getElementById('souls-txt').textContent = `ПЕПЕЛ: ${player.souls}`;
  const isBoss = (WORLD.roomIndex % 3 === 0);
  document.getElementById('room-name').textContent = isBoss
    ? `ЗАЛ ${WORLD.roomIndex} — ТРОН ПОВЕЛИТЕЛЯ (БОСС)`
    : `ЗАЛ ${WORLD.roomIndex} — ЦИТАДЕЛЬ ПЕПЛА`;
  document.getElementById('room-status').textContent = WORLD.enemies.length > 0
    ? `Врагов в зале: ${WORLD.enemies.length}`
    : `Зал очищен — Врата открыты!`;
  document.getElementById('relics-list').innerHTML = player.relics.map(r => `<span class="relic-tag">${r}</span>`).join('');

  for (let i = 1; i <= 3; i++) {
    const dot = document.getElementById(`cd-${i}`);
    if (player.comboWindow > 0 && player.comboStep >= i) dot.classList.add('active');
    else dot.classList.remove('active');
  }
  document.getElementById('cd-atk').style.height = player.atkCd > 0 ? `${(player.atkCd / player.atkCdMax) * 100}%` : '0%';
  document.getElementById('cd-dash').style.height = player.dashCd > 0 ? `${(player.dashCd / player.dashCdMax) * 100}%` : '0%';
  document.getElementById('cd-parry').style.height = player.parryCd > 0 ? `${(player.parryCd / player.parryCdMax) * 100}%` : '0%';
}

Controls.install({
  active: () => !paused && !pausedForModal && pendingRoom === null,
  pause: pauseGame,
  select: index => { if (pausedForModal) cardsContainer.children[index]?.click(); }
});
enterRoom(1);
// Bound catch-up after long stalls. All gameplay uses the same 120 Hz ticks,
// including low-refresh WebViews. Never step a second room in the same frame.
let prev = performance.now();
let accumulator = 0;
let simulationTime = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const elapsed = Math.max(0, Math.min(0.1, (now - prev) / 1000));
  prev = now;
  if (paused) return;
  if (pendingRoom !== null) {
    enterRoom(pendingRoom);
    accumulator = 0;
  } else if (pausedForModal) {
    accumulator = 0;
    return;
  } else {
    accumulator += elapsed;
    while (accumulator + 1e-9 >= Physics.STEP) {
      accumulator -= Physics.STEP;
      update(Physics.STEP);
      if (pendingRoom !== null || pausedForModal || paused) {
        accumulator = 0;
        break;
      }
    }
  }
  updateHUD();
  render();
}
requestAnimationFrame(loop);
