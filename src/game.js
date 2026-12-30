// World pixels stay independent of the Android display density.
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const VIEW_H = 390;
let W, H, stickInset, buttonInset, wallLimit;
function resize() {
  const width = Math.max(562, Math.min(1120, Math.round(window.innerWidth * VIEW_H / Math.max(1, window.innerHeight))));
  // Measure only on layout changes. Use canvas units so letterboxing,
  // CSS size limits and the phone's cutout all share the same bounds.
  let left = 0, right = 0, limit = 0;
  if (window.matchMedia?.('(pointer: coarse) and (orientation: landscape)').matches) {
    const view = canvas.getBoundingClientRect();
    const stick = document.getElementById('stick-zone').getBoundingClientRect();
    const dash = document.getElementById('btn-dash').getBoundingClientRect();
    if (view.width && stick.width && dash.width) {
      const scale = width/view.width;
      limit = Math.min(STONE.edge[2]-8,width*.4);
      left = Math.min(limit, Math.ceil((stick.right-view.left)*scale)+4);
      right = Math.min(limit, Math.ceil((view.right-dash.left)*scale)+4);
    }
  }
  if (W === width && stickInset === left && buttonInset === right) return false;
  stickInset = left;
  buttonInset = right;
  wallLimit = limit;
  if (W === width) return true;
  W = width;
  H = VIEW_H;
  canvas.width = W; canvas.height = H;
  ctx.imageSmoothingEnabled = false;
  return true;
}
window.addEventListener('resize', () => {
  if (!resize()) return;
  if (!attempts.current && !transition) return;
  cam.x = cameraX();
  updateHUD();
  render();
});
resize();
const GRAVITY = Physics.GRAVITY;
let hitstopTimer = 0;
const cam = { x: 0, y: 0, shake: 0 };

const newPlayerState = () => ({
  x: 120, y: 350, w: 32, h: 64,
  vx: 0, vy: 0,
  facing: 1,
  grounded: true,
  coyoteTimer: 0,
  wallDir: 0,
  ledgeGrab: null,
  releasedGrip: null,
  grabCooldown: 0,
  climbing: false,
  variableJump: false,
  skidTimer: 0,
  wallImpact: 0,
  landing: 0,
  landDuration: 0,
  offBalanceTimer: 0,
  knockdown: false,
  knockdownTimer: 0,
  comboStep: 0,
  comboWindow: 0,
  atkTimer: 0,
  atkDuration: 0.28,
  atkHitChecked: false,
  swing: null,
  atkCd: 0,
  atkCdMax: 0.3,
  downSmash: false,
  plungeStart: 0,
  igniteWindow: 0,
  ward: 0,
  dashTimer: 0,
  dashDuration: Motion.drive,
  rollBrake: 0,
  rollEntry: 0,
  rollRunOut: false,
  airDash: false,
  recoveryRoll: false,
  dashCd: 0,
  dashCdMax: Motion.cooldown,
  dodgeWindow: 0,
  parryWindow: 0,
  parryCd: 0,
  parryCdMax: 0.58,
  invuln: 0,
  stepPhase: 0,
  runLanding: false,
  lastStepSign: 1,
  pushOff: 0,
  flipAngle: 0,
  isWallFlipping: false,
  trail: []
});

const player = { ...newRun(), ...newPlayerState() };
const progress = ProgressStore.open();
const attempts = Attempts.create(progress,player);
Relics.onAcquire(player,attempts.discover);
const DEFEAT_DURATION = .46;
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
let simulationTime = 0;
let transition = null;
let interaction = null;
let firstAltarMemory = null;

function rectOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

// =====================================================
const relicModal = document.getElementById('relic-modal');
const cardsContainer = document.getElementById('cards-container');
let pausedForModal = false;
let paused = false;
const ritual = document.getElementById('ritual-modal');
const summon = document.getElementById('btn-summon');

function inPlay() {
  return attempts.current !== null && !transition && !paused && !pausedForModal;
}

function showRitual() {
  Controls.clear();
  hud.dialog(true);
  Ritual.show(attempts.profile,progress.status);
  if (Assets.ready) Ritual.paint();
}

function startAttempt() {
  if (ritual.hidden || ritual.inert || document.hidden || !Assets.ready || transition || !attempts.begin()) return;
  firstAltarMemory = Ritual.takeMemory();
  ritual.hidden = true;
  Controls.clear();
  alignClock();
  enterRoom(1);
  // The old defeat frame must not flash under the fresh HUD on slow displays.
  render();
}

function endAttempt() {
  if (!inPlay() || !attempts.finish(attempts.current.id,'death')) return;
  transition = {kind:'death', age:0};
  Controls.clear();
  hud.dialog(true);
  sfx.chime([220,165,110]);
}

function alignClock() {
  // Background tabs can suspend animation frames for the entire dialog.
  accumulator = 0;
  prev = Math.max(prev, performance.now());
}

function pauseGame(value) {
  Controls.clear();
  // If HOME arrives between using the portal and the next frame, hold
  // the queued door until Resume. Death already closed its attempt.
  if (!attempts.current) return;
  if (RelicBook.shown) {
    if (value!==true) RelicBook.close();
    return;
  }
  if (value === undefined) value = !paused;
  if (pausedForModal || value === paused) return;
  paused = value;
  hud.dialog(paused);
  document.getElementById('pause-modal').hidden = !paused;
  if (paused) {
    Ritual.warning('pause-warning',progress.status);
    document.getElementById('btn-resume').focus();
  }
  alignClock();
}

function openRelicModal() {
  if (!inPlay() || !WORLD.shrine || WORLD.shrine.used) return;
  Controls.clear();
  pausedForModal = true;
  hud.dialog(true);
  cardsContainer.innerHTML = '';
  const memory = WORLD.roomIndex===1 ? firstAltarMemory : null;
  firstAltarMemory=null;
  Relics.offer(player,Math.random,memory).forEach((rel, index) => {
    const card = hud.relicCard(rel, index, rel.id===memory);
    card.onclick = () => {
      if (document.hidden || RelicBook.shown || !pausedForModal || WORLD.shrine.used ||
          card.parentNode !== cardsContainer) return;
      const change = rel.apply(player);
      if (!change) return;
      sfx.chime(change.gained.length ? [440,587,880,1175,1760] : [440,587,880]);
      RelicCombat.attune(rel);
      hud.unlock(rel,change);
      WORLD.shrine.used = true;
      pausedForModal = false;
      alignClock();
      interaction = null;
      hud.dialog(false);
      relicModal.style.display = 'none';
      spawnParticles(WORLD.shrine.x, WORLD.shrine.y - 30, '#c4a46c', 25, 260);
      updateHUD();
    };
    cardsContainer.appendChild(card);
  });
  relicModal.style.display = 'flex';
  cardsContainer.children[0].focus();
}

function update(dt) {
  if (!inPlay()) return;
  if (hitstopTimer > 0) { hitstopTimer -= dt; return; }
  simulationTime += dt;
  attempts.current.seconds += dt;

  if (input.jumpBuffer > 0) input.jumpBuffer -= dt;
  if (player.coyoteTimer > 0) player.coyoteTimer -= dt;
  if (player.grabCooldown > 0) player.grabCooldown -= dt;
  if (player.atkCd > 0) player.atkCd -= dt;
  if (player.comboWindow > 0) {
    player.comboWindow -= dt;
    if (player.comboWindow <= 0) player.comboStep = 0;
  }
  Motion.tick(player,dt);
  if (player.dashCd > 0) player.dashCd -= dt;
  if (player.parryWindow > 0) player.parryWindow -= dt;
  if (player.parryCd > 0) player.parryCd -= dt;
  if (player.invuln > 0) player.invuln -= dt;
  if (player.offBalanceTimer > 0) player.offBalanceTimer -= dt;
  player.igniteWindow = Math.max(0,player.igniteWindow-dt);

  // A ledge owns movement input for the entire tick, even on release.
  if (player.ledgeGrab) {
    player.vx = 0; player.vy = 0;
    player.x = player.ledgeGrab.x;
    player.y = player.ledgeGrab.y;
    player.isWallFlipping = false;
    if (input.y > 0.45 || input.dashPressed) {
      player.releasedGrip = player.ledgeGrab;
      player.ledgeGrab = null;
      player.grabCooldown = 0.35;
    } else if (input.jumpBuffer > 0 || input.y < -0.4) {
      player.vy = -Physics.CLIMB_SPEED;
      player.vx = player.ledgeGrab.dir * 210;
      player.climbing = true;
      player.isWallFlipping = true;
      player.flipAngle = 0;
      player.releasedGrip = player.ledgeGrab;
      player.ledgeGrab = null;
      player.grabCooldown = 0.35;
      sfx.jump();
    }
    Controls.clearActions();
    updateWorldEntities(dt);
    return;
  }

  updateActions(dt);

  if (player.dashTimer <= 0) {
    if (player.atkTimer > 0 || player.offBalanceTimer > 0 || player.knockdown || player.parryWindow > 0) {
      player.vx *= Math.exp(-4 * dt);
    } else Motion.steer(player,dt);
  }

  // A short air dash suspends the fall on launch. Leaving the edge
  // during a ground roll or recovering from a knockdown never does.
  if (!player.airDash || player.dashTimer < player.dashDuration - .075) {
    let g = GRAVITY;
    if (player.variableJump && !input.jumpHeld) {
      player.vy = Physics.releaseJump(player.vy);
      player.variableJump = false;
    }
    if (player.vy > 0) g *= 1.22;
    player.vy = Math.min(920, player.vy + g * dt);

    if (player.vy >= 0) player.variableJump = player.climbing = false;
    if (input.y <= 0 && !player.downSmash && !player.knockdown && player.grabCooldown <= 0 && player.wallDir !== 0 && !player.grounded && player.vy > 95 && Math.sign(input.x) === player.wallDir) {
      player.vy = 95;
      player.isWallFlipping = false;
      if (fxRandom() < 0.4) spawnParticles(player.x + (player.wallDir > 0 ? player.w : 0), player.y + 24, '#7b849b', 1, 40, 120);
    }
  }

  if (input.jumpBuffer > 0 && player.dashTimer <= 0 && !player.downSmash && !player.knockdown && player.offBalanceTimer <= 0) {
    if (player.grounded || player.coyoteTimer > 0) {
      player.vy = -Physics.JUMP_SPEED;
      player.variableJump = true;
      player.grounded = false;
      player.coyoteTimer = 0;
      player.rollBrake = player.skidTimer = player.landing = 0;
      input.jumpBuffer = 0;
      sfx.jump();
      spawnParticles(player.x + player.w / 2, player.y + player.h, '#9296a0', 8, 130, 200);
    } else if (player.grabCooldown <= 0 && player.wallDir !== 0 && !player.grounded) {
      player.grabCooldown = 0.25;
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
  let travel = player.vx * dt;
  // Releasing the stick next to a foe should brake on the near side.
  // An intentional run, jump, dodge or knockback still crosses freely.
  const coasting = !input.x && player.grounded && player.dashTimer<=0 &&
    !player.rollBrake && !player.knockdown && player.invuln<=0;
  if ((player.atkTimer > 0 || coasting || input.attackBuffer>0 && player.grounded) &&
      !player.downSmash && player.offBalanceTimer <= 0 && player.dashTimer<=0) {
    for (const e of WORLD.enemies) {
      if (e.hp > 0) travel = lungeDistance(player, e, travel);
    }
    if (travel !== player.vx * dt) player.vx = 0;
  }
  player.wallDir = Physics.moveX(player, travel, WORLD.platforms);
  if (player.wallDir) {
    if (player.dashTimer > 0) Motion.plantFoot(player,true);
    else if (player.grounded && Math.abs(player.vx)>205) player.wallImpact = Motion.brace;
    if (!player.climbing) player.vx = 0;
    player.skidTimer = player.rollBrake = 0;
  } else player.wallImpact = 0;
  const impactVy = player.vy;
  const dropping = input.y > 0 && !player.downSmash && !player.knockdown && player.dashTimer <= 0;
  const support = Physics.moveY(player, player.vy * dt, WORLD.platforms, dropping);
  player.grounded = Boolean(support);
  if (!support || Math.abs(player.vx)>110) player.landing = 0;
  if (!support || !player.vx) player.pushOff = 0;
  if (support) {
    landOn(support.y, impactVy);
  } else if (wasGrounded && dropping) {
    player.coyoteTimer = 0;
    player.grabCooldown = 0.23;
  }

  const dir = Math.sign(input.x);
  // A climb can outlast the grab timer. The same handhold stays released
  // until feet touch a surface or the player genuinely moves away.
  if (player.releasedGrip && (player.grounded || Math.abs(player.x-player.releasedGrip.x)>player.w)) {
    player.releasedGrip = null;
  }
  if (dir && input.y <= 0 && !player.grounded && player.vy > 0 && player.vx * dir >= 0 &&
      player.grabCooldown <= 0 && player.dashTimer <= 0 && !player.knockdown &&
      !player.downSmash && player.atkTimer <= 0 && player.offBalanceTimer <= 0 && player.parryWindow <= 0) {
    const grab = Physics.ledge(player, dir, WORLD.platforms, player.releasedGrip);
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
  if (player.grounded && !player.landing && player.dashTimer <= 0 && player.skidTimer <= 0 && player.rollBrake <= 0 && Math.abs(player.vx) > 20) {
    if (wasGrounded) player.stepPhase += Math.abs(player.x - oldX) * Physics.STRIDE_PHASE;
    const curSign = Math.sin(player.stepPhase) >= 0 ? 1 : -1;
    if (curSign !== player.lastStepSign) {
      player.lastStepSign = curSign;
      sfx.step();
      spawnParticles(player.x + player.w / 2, player.y + player.h, '#5c6478', 2, 55, 180);
    }
  }

  if (player.runLanding && (!player.grounded || player.stepPhase>=Motion.touchdown ||
      player.vx*player.facing<140 || player.skidTimer>0 || player.dashTimer>0 ||
      player.atkTimer>0 || player.parryWindow>0 || player.knockdown)) player.runLanding=false;

  function landOn(surfaceY, vyBefore) {
    player.variableJump = player.climbing = false;
    player.isWallFlipping = false;
    if (player.dashTimer <= 0) player.flipAngle = 0;
    if (player.downSmash) player.atkTimer = 0;
    if (vyBefore > 220) {
      Motion.land(player,vyBefore);
      sfx.step();
      spawnParticles(player.x + player.w / 2, surfaceY, '#7b849b', 6, 110, 220);
    }
    if (player.downSmash) {
      player.downSmash = false;
      cam.shake = 12;
      sfx.impact(true);
      spawnParticles(player.x + player.w / 2, surfaceY, '#e05364', 26, 350);
      RelicCombat.plunge(surfaceY);
    }
    player.coyoteTimer = 0.13;
  }

  updateWorldEntities(dt);
}

function updateWorldEntities(dt) {
  if (!inPlay()) return;
  const pxCenter = player.x + player.w / 2;
  const pyCenter = player.y + player.h / 2;

  for (let i = player.trail.length - 1; i >= 0; i--) {
    player.trail[i].life -= dt;
    if (player.trail[i].life <= 0) player.trail.splice(i, 1);
  }
  if (player.dashTimer > 0 && Math.abs(player.vx)>450 &&
      (!player.trail.length || player.trail.at(-1).life <= .064)) {
    const t = 1-player.dashTimer/player.dashDuration;
    const height = player.airDash ? 38 : 15+25*Math.cos(t*Math.PI)**2;
    player.trail.push({x:pxCenter,y:player.y+player.h-height,facing:player.facing,life:.09});
  }

  updateProps(dt, pxCenter, pyCenter);
  if (transition) return;
  RelicCombat.tick(dt);
  updateEnemies(dt, pxCenter, pyCenter);
  if (transition) return;
  if (WORLD.enemies.length === 0) attempts.confirm();

  // Алтарь и врата
  const nearShrine = WORLD.shrine && !WORLD.shrine.used && Math.hypot(pxCenter - WORLD.shrine.x, (player.y + player.h) - WORLD.shrine.y) < 75;
  const nearPortal = WORLD.portal && WORLD.enemies.length === 0 && Math.hypot(pxCenter - WORLD.portal.x, (player.y + player.h) - WORLD.portal.y) < 85;

  interaction = nearShrine ? 'shrine' : nearPortal ? 'portal' : null;
  if (interaction) {
    if (input.usePressed) {
      input.usePressed = false;
      if (nearShrine) openRelicModal();
      else if (nearPortal) {
        transition = {kind:'door', room:WORLD.roomIndex + 1};
        return;
      }
    }
  } else {
    input.usePressed = false;
  }

  updateEffects(dt);

  // Камера
  const targetCamX = cameraX();
  // Keep a full jump from the floor inside the vertical dead zone.
  // When climbing, follow the higher tier and reveal the landing below.
  const floorView = WORLD.FLOOR_Y - VIEW_H + 55;
  const fallLook = Math.max(0, Math.min(95, (player.vy - 100) * .14));
  const targetCamY = Math.min(floorView, player.y - VIEW_H * .39 + fallLook);
  cam.x += (targetCamX - cam.x) * Math.min(1, dt * 8);
  // A roll can briefly outrun the camera, especially beside a cutout.
  cam.x = Math.max(player.x+player.w+buttonInset-W, Math.min(cam.x,player.x-stickInset));
  cam.y += (targetCamY - cam.y) * Math.min(1, dt * (player.vy > 150 ? 9.5 : 7));
  cam.y = Math.max(cam.y, player.y + player.h - VIEW_H + 40);
  if (cam.shake > 0) cam.shake = Math.max(0, cam.shake - dt * 28);

}

function cameraX() {
  // Stay below the follow lag (about 117 ms) so the camera never passes
  // the stopping point. Short lunges read better against a steady floor.
  const lead = player.atkTimer>0 ? .035 : .105;
  const look = Math.max(-40, Math.min(40, player.vx * lead));
  const margin = Math.min(115, W * .18);
  const center = player.x + player.w / 2 + look - W / 2;
  // Keep the entrance framed, then reveal more wall behind the stick
  // when retreating into the last few steps of the left corner.
  const extra = Math.max(0,Math.min(wallLimit,stickInset+20)-margin);
  const t = Math.max(0,1-player.x/Math.max(180,1.7*extra));
  const left = margin + extra*t*t*(3-2*t);
  const right = Math.max(margin,Math.min(wallLimit,buttonInset+8));
  return Math.max(-left, Math.min(WORLD.roomWidth - W + right, center));
}

function enterRoom(number) {
  if (!attempts.current) return;
  RelicBook.close();
  if (transition?.kind === 'door') sfx.chime(number%3 === 0 ? [147, 196, 220] : [293, 440, 587]);
  transition = null;
  attempts.enter(number);
  Object.assign(player, newPlayerState());
  Controls.clearActions();
  hitstopTimer = 0;
  pausedForModal = false;
  hud.dialog(paused);
  relicModal.style.display = 'none';
  cardsContainer.innerHTML = '';
  interaction = null;
  generateRoom(number, player);
  cam.x = cameraX();
  cam.y = WORLD.FLOOR_Y - VIEW_H + 55;
  cam.shake = 0;
  hud.roomStart();
  updateHUD();
}

Controls.install({
  active: () => Assets.ready && !document.hidden && inPlay(),
  pause: pauseGame,
  select: index => { if (pausedForModal && !RelicBook.shown) cardsContainer.children[index]?.click(); }
});
summon.onclick = startAttempt;
showRitual();
// Bound catch-up after long stalls. All gameplay uses the same 120 Hz ticks,
// including low-refresh WebViews. Never step a second room in the same frame.
let prev = performance.now();
let accumulator = 0;
function loop(now) {
  requestAnimationFrame(loop);
  advanceFrame(now);
}
function advanceFrame(now) {
  const elapsed = Math.max(0, Math.min(0.1, (now - prev) / 1000));
  prev = now;
  if (!Assets.ready || paused) return;
  if (!ritual.hidden) {
    Ritual.paint();
    return;
  }
  if (transition?.kind === 'death') {
    transition.age += elapsed;
    render();
    if (transition.age >= DEFEAT_DURATION || reducedMotion?.matches) {
      transition = null;
      showRitual();
    }
    return;
  }
  if (transition?.kind === 'door') {
    enterRoom(transition.room);
    accumulator = 0;
  } else if (pausedForModal) {
    accumulator = 0;
    return;
  } else {
    accumulator += elapsed;
    while (accumulator + 1e-9 >= Physics.STEP) {
      accumulator -= Physics.STEP;
      update(Physics.STEP);
      if (!inPlay()) {
        accumulator = 0;
        break;
      }
    }
  }
  updateHUD();
  render();
}
requestAnimationFrame(loop);
