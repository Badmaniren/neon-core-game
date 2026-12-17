// A roll takes 28 simulation ticks. The feet then take the load. Steering
// and actions are available throughout braking, including on the first tick.
const Motion = (() => {
  const drive = 28 * Physics.STEP;
  const cooldown = .62;
  const plant = 21 * Physics.STEP;
  const strideOut = 10 * Physics.STEP;
  const pushOff = 12 * Physics.STEP;
  const touchdown = Math.PI*2/3;
  const skid = 19 * Physics.STEP;
  const brace = 17 * Physics.STEP;
  const ease = t => t*t*(3-2*t);
  const speedAt = (t, entry, recovery) => {
    const peak = recovery ? 560 : 700;
    const exit = recovery ? 310 : 370;
    if (t < .25) return entry + (peak-entry)*ease(t/.25);
    if (t < .53) return peak;
    return peak + (exit-peak)*ease(Math.min(1,(t-.53)/.47));
  };

  function start(p) {
    const recovery = p.knockdown;
    p.knockdown = false;
    p.knockdownTimer = 0;
    p.recoveryRoll = recovery;
    p.airDash = !recovery && !p.grounded;
    p.dashDuration = recovery ? 30*Physics.STEP : drive;
    p.dashTimer = p.dashDuration;
    p.dashCd = p.dashCdMax = cooldown * (recovery ? .5 : 1);
    p.dodgeWindow = recovery ? .35 : .28;
    p.invuln = Math.max(p.invuln, p.dodgeWindow);
    if (input.x) p.facing = Math.sign(input.x);
    p.rollEntry = Math.min(p.moveSpeed, Math.max(66, p.vx*p.facing));
    p.vy = recovery ? -190 : 0;
    p.rollRunOut = false;
    p.rollBrake = 0;
    p.skidTimer = 0;
    p.trail.length = 0;
    sfx.dash();
    if (p.grounded) grit(p, -13, -1, 5);
    if (recovery) addFloatText(p.x + p.w/2, p.y - 18, 'Перекат', '#a2e2ef', true);
  }

  function propel(p, dt) {
    // Midpoint sampling integrates the velocity without a one-tick boost.
    const t = 1 - (p.dashTimer - dt/2)/p.dashDuration;
    p.vx = p.facing * speedAt(t, p.rollEntry, p.recoveryRoll);
    if (p.dashTimer > .075) input.jumpBuffer = input.attackBuffer = 0;
    else if (input.atkPressed) input.attackBuffer = ATTACK_BUFFER;
    input.atkPressed = false;
  }

  function plantFoot(p, wall = false) {
    p.dashTimer = 0;
    if (!wall && !p.airDash) RelicCombat.rolled();
    p.recoveryRoll = p.airDash = false;
    p.grabCooldown = Math.max(p.grabCooldown, .10);
    p.rollBrake = wall ? 0 : plant;
    p.rollRunOut = !wall && input.x*p.facing > .3;
    if (wall) {
      p.vx = 0;
      p.wallImpact = brace;
      p.trail.length = 0;
    }
    if (p.grounded) {
      grit(p, wall ? 12 : 16, 1, wall ? 5 : 9);
      sfx.brake();
    }
  }

  function tick(p, dt) {
    p.dodgeWindow = Math.max(0,p.dodgeWindow-dt);
    p.wallImpact = Math.max(0,p.wallImpact-dt);
    p.landing = Math.max(0,p.landing-dt);
    p.rollBrake = Math.max(0,p.rollBrake-dt);
    p.skidTimer = Math.max(0,p.skidTimer-dt);
    p.pushOff = Math.max(0,p.pushOff-dt);
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      if (p.dashTimer < 1e-8) plantFoot(p);
    }
  }

  function steer(p, dt) {
    const dir = Math.sign(input.x);
    const target = p.moveSpeed*input.x;
    const reversing = dir && p.vx*dir < 0;
    if (p.rollBrake > 0 && !p.vx && dir && dir !== p.facing) p.rollBrake = 0;
    if (p.rollBrake > 0) {
      const forward = dir === p.facing;
      p.rollRunOut = input.x*p.facing > .3;
      const traction = !p.grounded ? 980 : forward ? 1310 : dir ? 3020 : 2190;
      // Countersteering must first load the front foot and reach zero.
      p.vx = Physics.approach(p.vx, reversing ? 0 : target, traction*dt);
      if (p.grounded && p.rollBrake > .04 && Math.abs(p.vx)>140 && fxRandom() < dt*40) {
        grit(p,16,1,1);
      }
      if (!p.grounded || (reversing && !p.vx)) p.rollBrake = 0;
      else if (p.rollRunOut && p.rollBrake <= plant-strideOut+1e-8) {
        p.rollBrake = 0;
        p.stepPhase = Math.PI*.34;
        p.lastStepSign = 1;
      }
      return;
    }
    const braking = p.grounded && (reversing || !dir);
    if (!braking) p.skidTimer = 0;
    if (braking && p.skidTimer <= 0 && Math.abs(p.vx) > 215) {
      p.skidTimer = skid;
      grit(p, 14, 1, 5);
      sfx.brake();
    }
    if (dir && !reversing && p.skidTimer <= 0 && !p.isWallFlipping) p.facing = dir;
    // Keep the wall kick and the climb's authored arc. An ordinary jump
    // responds faster to a deliberate reversal than to lifting the thumb.
    const accel = p.grounded ? (reversing ? 3010 : dir ? 2140 : 2050) :
      p.isWallFlipping || p.climbing ? (dir ? 930 : 300) : (reversing ? 1760 : dir ? 1280 : 485);
    const starting = p.grounded && dir && p.vx*dir<=0;
    p.vx = Physics.approach(p.vx, target, accel*dt);
    if (starting && p.vx*dir>0) {
      p.pushOff = reversing ? pushOff*.58 : pushOff;
      p.stepPhase = 0;
      p.lastStepSign = 1;
    }
    if (reversing && p.vx*dir >= 0) {
      if (!p.isWallFlipping) p.facing = dir;
      p.skidTimer = 0;
    }
  }

  function land(p, speed) {
    const load = Math.min(1, (speed - 220)/530);
    // Running takes the load with the next stride. With both feet planted,
    // a steeper fall gets a deeper, longer recovery without locking input.
    if (!p.knockdown && p.dashTimer <= 0 && p.atkTimer <= 0 && p.parryWindow <= 0) {
      if (Math.abs(p.vx) < 100 && speed >= 320) {
        p.landing = p.landDuration = .09+load*.086;
      } else if (Math.abs(p.vx) > 100) {
        p.stepPhase = 0;
        p.lastStepSign = 1;
        p.runLanding = speed>=320 && p.vx*p.facing>=160;
      }
    }
    if (speed > 450) {
      grit(p, 10, 1, 3);
      grit(p, -10, -1, 3);
    }
  }

  // Scraping grit travels along the ground. Keep it out of gameplay RNG.
  function grit(p, offset, sign, count) {
    for (let n=0; n<count && WORLD.particles.length<340; n++) {
      const life = .09+fxRandom()*.16;
      WORLD.particles.push({
        x:p.x+p.w/2+p.facing*offset, y:p.y+p.h-2,
        vx:p.facing*sign*(40+fxRandom()*120), vy:-16-fxRandom()*65,
        gravity:420, size:2+Math.floor(fxRandom()*3),
        life,maxLife:life, color:n%3 ? '#ae8571' : '#ffd595'
      });
    }
  }
  return {drive,cooldown,plant,skid,brace,strideOut,pushOff,touchdown,start,propel,tick,steer,land,plantFoot};
})();
