// The atlas contains complete poses. Each frame is trimmed around a pivot
// between the feet. Simulation boxes and visual extents are independent.
const Actors = (() => {
  // Repainting one shared canvas after every draw forces pending sprite
  // copies to flush. Keep a small FIFO of trimmed atlas masks instead.
  const masks = new Map();
  const MASK_LIMIT = 24;
  const tau = Math.PI * 2;
  const { sin, cos, floor, round, min, max } = Math;
  const wrap = t => t - floor(t);

  function frame(set, action, phase) {
    const frames = ATLAS[set][action];
    const t = min(1,max(0,phase));
    if (action==='run') return frames[round(t*frames.length)%frames.length];
    return frames[ONE_SHOTS.has(action) ? round(t*(frames.length-1)) : min(frames.length-1,floor(t*frames.length))];
  }

  function silhouette(sheet, rect, tint) {
    const [x,y,w,h] = rect;
    const key=(sheet===Assets.images.actors?'hero':'foe')+x+','+y+tint;
    if (masks.has(key)) return masks.get(key);
    let flash;
    if (masks.size===MASK_LIMIT) {
      const oldest=masks.keys().next().value;
      flash=masks.get(oldest);
      masks.delete(oldest);
    } else flash=document.createElement('canvas');
    flash.width=w;
    flash.height=h;
    const mask=flash.getContext('2d');
    mask.imageSmoothingEnabled=false;
    mask.drawImage(sheet,x,y,w,h,0,0,w,h);
    mask.globalCompositeOperation = 'source-in';
    mask.fillStyle = tint;
    mask.fillRect(0,0,w,h);
    mask.globalCompositeOperation = 'source-over';
    masks.set(key,flash);
    return flash;
  }

  function paint(rect, tint, evading = false, sheet = Assets.images.actors) {
    const [x,y,w,h,ox,oy] = rect;
    if (evading) {
      // One-pixel rim is visible during the dodge only. No strobe or
      // full-body flash, including when the roll ends against a wall.
      const flash=silhouette(sheet,rect,'#a1edffdc');
      ctx.drawImage(flash,0,0,w,h,-ox-1,-oy,w,h);
      ctx.drawImage(flash,0,0,w,h,-ox+1,-oy,w,h);
      ctx.drawImage(flash,0,0,w,h,-ox,-oy-1,w,h);
    }
    ctx.drawImage(sheet, x,y,w,h, -ox,-oy,w,h);
    if (tint) {
      const flash=silhouette(sheet,rect,tint);
      ctx.drawImage(flash,0,0,w,h,-ox,-oy,w,h);
    }
  }

  function shadow(b) {
    const x = b.x + b.w / 2, feet = b.y + b.h;
    let y = WORLD.FLOOR_Y;
    for (const p of WORLD.platforms) {
      if (x > p.x && x < p.x + p.w && p.y >= feet - 1 && p.y < y) y = p.y;
    }
    const strength = max(0, 1 - (y - feet) / 160);
    if (!strength) return;
    ctx.fillStyle = 'rgba(9,6,19,0.62)';
    ctx.beginPath();
    ctx.ellipse(round(x), round(y), b.w * .7 * strength, 3 * strength, 0, 0, tau);
    ctx.fill();
  }

  // Limit broad weapon arcs and trailing cloth to the visible side of
  // solid stone. Leave a pixel of overlap at the point of contact.
  function clipWalls(x, feet) {
    let active = false;
    for (const p of WORLD.platforms) {
      if (p.type !== 'wall' || p.x-x > 168 || p.x+p.w-x < -168 || p.y >= feet) continue;
      if (!active) {
        ctx.beginPath();
        ctx.rect(x-196,feet-216,392,260);
        active = true;
      }
      ctx.rect(p.x+1,p.y+1,p.w-2,p.h-1);
    }
    if (active) ctx.clip('evenodd');
  }

  function slash(rect, color, reach, turn, fade) {
    if (rect.length < 8) return;
    // Match the tip baked into this particular sprite. A longer relic
    // reach gets a secondary arc, without detaching the main trail.
    const x = rect[6] - 6, y = rect[7] + 33;
    const angle = Math.atan2(y, x);
    const radius = Math.hypot(x,y);
    ctx.save();
    ctx.globalAlpha *= fade;
    ctx.beginPath();
    ctx.rect(-160, -185, 320, 186);
    ctx.clip();
    ctx.translate(6, -33);
    function crescent(r, width, span, tint) {
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.arc(0, 0, r, angle, angle-turn*span, turn > 0);
      const mid = angle-turn*span*.5;
      const curve = (r-width) / cos(span*.5);
      ctx.quadraticCurveTo(cos(mid)*curve,sin(mid)*curve,cos(angle)*(r-width),sin(angle)*(r-width));
      ctx.closePath();
      ctx.fill();
    }
    const span = turn === 1 ? 1.82 : min(1.82,max(.1,.52-angle));
    crescent(radius+2, 7, span, color);
    crescent(radius+2, 2.4, span*.82, '#fffbe1');
    if (reach > radius + 9) {
      ctx.globalAlpha *= .66;
      crescent(reach-6,3,span*.84,color);
    }
    ctx.restore();
  }

  function playerPose(p) {
    const time = simulationTime;
    if (p.ledgeGrab) return ['hang', wrap(time)];
    if (p.dashTimer > 0) return [p.airDash ? 'airDash' : 'roll',1-(p.dashTimer-Physics.STEP)/p.dashDuration];
    if (p.knockdown) return ['knockdown',1-p.knockdownTimer/.65];
    if (p.downSmash) return ['plunge',wrap(time*4)];
    if (p.atkTimer > 0 && p.comboStep) return ['swing' + p.comboStep,swingPhase(p)];
    if (p.parryWindow > 0) return ['parry', 1-p.parryWindow/PARRY_DURATION];
    if (p.invuln > .57) return ['wounded',(.7-p.invuln)/.13];
    if (p.offBalanceTimer > 0 || p.atkTimer > 0) return ['stun',wrap(time*2)];
    if (p.climbing) return ['climb',1+p.vy/Physics.CLIMB_SPEED];
    if (p.isWallFlipping) return ['flip',p.flipAngle/tau];
    if (!p.grounded) {
      if (p.wallDir && p.wallDir === Math.sign(input.x) && p.vy > 0 && p.grabCooldown <= 0) return ['wall',wrap(time*2)];
      return p.vy<0 ? ['rise',1+p.vy/Physics.JUMP_SPEED] : ['fall',p.vy/Physics.JUMP_SPEED];
    }
    if (p.wallDir === p.facing) return ['brace',1-p.wallImpact/Motion.brace];
    if (p.rollBrake > 0) {
      const loaded = Motion.plant-p.rollBrake;
      return p.rollRunOut ? ['strideOut', loaded/Motion.strideOut] : ['plant',loaded/Motion.plant];
    }
    if (p.skidTimer > 0) return ['skid',1-p.skidTimer/Motion.skid];
    if (p.landing > 0) return ['land',1-p.landing/p.landDuration];
    if (p.runLanding) return ['touchdown',p.stepPhase/Motion.touchdown];
    if (p.pushOff > 0) return ['pushOff',1-p.pushOff/Motion.pushOff];
    if (Math.abs(p.vx) > 18) return ['run', wrap(p.stepPhase/tau)];
    return ['idle',wrap(time*.82)];
  }

  function knight(p) {
    const [action, phase] = playerPose(p);
    const rect = frame(p.weaponType, action, phase);
    const x = p.x + p.w / 2, feet = p.y + p.h;
    shadow(p);
    ctx.save();
    clipWalls(x,feet);
    if (action==='plunge') {
      // The tip leads the feet in the air, but cannot pierce the surface
      // that will catch this strike on the next simulation tick.
      let bottom=feet+32;
      for (const s of WORLD.platforms) {
        if (x>=s.x && x<=s.x+s.w && s.y>=feet && s.y<bottom) bottom=s.y;
      }
      ctx.beginPath();
      ctx.rect(x-150,bottom-200,300,200);
      ctx.clip();
    }
    // A narrow ember trail leaves the silhouette and hand contacts clear.
    for (const echo of p.trail) {
      const alpha = echo.life/.09;
      const left = round(echo.x-echo.facing*12);
      const y = round(echo.y);
      ctx.globalAlpha = alpha*.7;
      ctx.fillStyle = '#d03541';
      ctx.fillRect(left,y,-echo.facing*round(40*alpha),2);
      ctx.fillStyle = '#ffc36b';
      ctx.fillRect(left-echo.facing*15,y-3,-echo.facing*round(24*alpha),1);
    }
    ctx.globalAlpha = 1;
    ctx.translate(round(x),round(feet));
    ctx.scale(p.facing,1);
    if (action === 'roll' || action === 'flip' || action === 'airDash') {
      paint(rect, '',p.dodgeWindow>0);
    } else {
      if (!p.dodgeWindow && p.invuln > 0 && p.invuln < .57 && sin(simulationTime*42) > 0) ctx.globalAlpha = .65;
      paint(rect,p.invuln > .62 ? '#ffc7afaa' : '',p.dodgeWindow>0);
      if (p.igniteWindow>0 && action.startsWith('swing')) RelicEffects.blade(rect,simulationTime);
      if (action.startsWith('swing') && phase > .30 && phase < .68) {
        const turn = p.comboStep === 2 ? -1 : 1;
        slash(rect,p.igniteWindow>0?'#ff8935':p.swordColor,attackReach(p),turn,min(1,(.68-phase)*4,(phase-.30)*10));
      }
      if (action === 'parry') {
        ctx.strokeStyle = '#cef5fa';
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = .38 + p.parryWindow;
        ctx.beginPath();
        ctx.arc(-4,-35,36,-1.12,1.15);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function enemyPose(e) {
    const t = simulationTime + e.stepPhase / tau;
    if (e.state === 'windup') return ['windup',1-e.timer/e.atkDuration];
    if (e.state === 'strike') return ['strike',.30*(1-e.timer/ENEMY_CONTACT)];
    if (e.state === 'recover') return ['strike',1-.6*e.timer/ENEMY_STYLE[e.type].recover];
    if (e.state === 'stunned') return ['stun',wrap(t)];
    if (e.state === 'stagger') return ['wounded',1-e.timer/(e.staggerDuration || .25)];
    if (e.legBroken) return ['crawl',wrap(t*2)];
    if (!e.grounded && e.type !== 'wraith') return e.vy<0 ?
      ['rise',1+e.vy/Physics.JUMP_SPEED] : ['fall',e.vy/Physics.JUMP_SPEED];
    if (Math.abs(e.vx)>15) return ['run',wrap(e.stepPhase/tau)];
    return ['idle',wrap(t*.76)];
  }

  function warnSlam(direction, phase) {
    const first = SLAM_OFFSET;
    ctx.save();
    ctx.scale(direction,1);
    // Small travelling chevrons preview the dangerous side of the floor.
    ctx.globalAlpha = min(.98,.32+phase*1.5);
    ctx.fillStyle = '#6b2434';
    ctx.fillRect(first-10,1,132,7);
    for (let i=0; i<4; i++) {
      const t = wrap(phase*1.6+i*.25);
      const x = first + round(t*114);
      ctx.fillStyle = t<.34 ? '#fff4b4' : t<.71 ? '#ffae56' : '#f5653e';
      ctx.fillRect(x-9,4,10,1);
      ctx.fillRect(x-2,1,3,2);
      ctx.fillRect(x+1,3,3,3);
      ctx.fillRect(x-2,6,3,2);
    }
    ctx.restore();
  }

  function enemy(e) {
    const x = round(e.x+e.w/2), feet = round(e.y+e.h);
    const [action,phase] = enemyPose(e);
    const set = e.type + (e.disarmed ? 'Bare' : '');
    const rect = frame(set,action,phase);
    const boss = e.type === 'boss', ghost = e.type === 'wraith';
    const scale = ENEMY_STYLE[e.type].scale;
    shadow(e);
    ctx.save();
    if (!ghost) clipWalls(x,feet);
    ctx.translate(x,feet);
    if (boss) {
      if (action==='windup' && e.waveReady!==false && canSlam(e,x)) warnSlam(e.facing,phase);
      ctx.strokeStyle = '#ffa33a88';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(0,-71,41,0,tau); ctx.stroke();
      for (let i=0;i<19;i++) {
        ctx.save();ctx.translate(0,-71);ctx.rotate(tau*i/19+simulationTime*.08);
        ctx.fillStyle='#ffc977bb';ctx.fillRect(-1,39,2,6);ctx.restore();
      }
    }
    ctx.scale(e.facing*scale,scale);
    if (ghost) ctx.globalAlpha = .92;
    const tell = action === 'windup';
    // Keep the outline and the boss windup legible through hit-stop.
    const tint=tell && phase > .77 ? '#ff80206e' : e.flashTimer > .052 ? '#ffefd981' : '';
    paint(rect,tint,false,Assets.images.foes);
    if (e.state === 'strike' || e.state === 'recover' && phase < .5) {
      if (ghost) {
        ctx.fillStyle='#bcf8ff';
        ctx.globalAlpha=.78*(1-phase*1.9);
        ctx.fillRect(rect[6]-32,rect[7]-1,37,2);
        ctx.fillRect(rect[6]-42,rect[7]+3,20,1);
      } else slash(rect,'#ff8840',ENEMY_STYLE[e.type].range/scale,1,Math.max(0,1-phase*2));
    }
    ctx.restore();
  }

  // The Wraith commits to a direction and elevation during windup.
  // A badge above the head communicates the lateral swing, not a hitbox
  // or a promise that attackY is exactly where the eased actor will be.
  function wraithTell(x,y,direction,phase) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(direction,1);
    ctx.fillStyle='#17202e';
    ctx.strokeStyle=phase>.72?'#fff3ac':'#ffb67d';
    ctx.lineWidth=1.5;
    ctx.beginPath();
    ctx.moveTo(-16,-8);ctx.lineTo(9,-8);ctx.lineTo(17,0);
    ctx.lineTo(9,8);ctx.lineTo(-16,8);ctx.closePath();
    ctx.fill();ctx.stroke();
    ctx.strokeStyle='#fff0ce';
    ctx.lineWidth=2.5;
    for (const offset of [-8,1]) {
      ctx.beginPath();
      ctx.moveTo(offset,-4);ctx.lineTo(offset+5,0);ctx.lineTo(offset,4);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Strike cues must stay above particles, damage numbers and cloth.
  function signal(e) {
    const x=round(e.x+e.w/2);
    const boss=e.type==='boss';
    const [action,phase]=enemyPose(e);
    const tell=action==='windup';
    if (tell) {
      const y=round(e.y-(boss?41:23));
      const counter = parryCue(e);
      // Keep the familiar blue parry cross when reachable. Otherwise the
      // wraith has its own directional silhouette, even without color.
      if (e.type==='wraith' && !counter) {
        wraithTell(x,y,e.facing,phase);
        return;
      }
      ctx.fillStyle = counter ? '#165376' : '#2c101a';
      ctx.beginPath();
      ctx.moveTo(x-8,y);ctx.lineTo(x,y-11);ctx.lineTo(x+8,y);ctx.lineTo(x,y+11);ctx.fill();
      ctx.strokeStyle = counter ? '#bcffff' : phase>.72 ? '#fff3ac':'#ff8145';
      ctx.lineWidth=counter ? 2 : 1.5;
      ctx.stroke();
      ctx.fillStyle=ctx.strokeStyle;
      if (counter) {
        ctx.fillRect(x-1,y-6,2,12);
        ctx.fillRect(x-4,y-1,8,2);
        ctx.fillRect(x-15,y-1,5,2);
        ctx.fillRect(x+10,y-1,5,2);
      } else {
        ctx.fillRect(x-1,y-5,3,6);
        ctx.fillRect(x-1,y+3,3,2);
      }
    } else if (action === 'stun') {
      for(let j=0;j<3;j++){
        const a=simulationTime*5+j*tau/3;
        ctx.fillStyle='#8eedff';ctx.fillRect(round(x+cos(a)*14),round(e.y-7+sin(a)*5),4,3);
      }
    } else if (e.hp < e.maxHp && !boss) {
      const y=round(e.y-16);
      ctx.fillStyle='#1f101a';ctx.fillRect(x-18,y,36,5);
      ctx.fillStyle='#ed6456';ctx.fillRect(x-17,y+1,round(34*e.hp/e.maxHp),3);
    }
  }

  function debris(c) {
    const part = c.kind === 'skull' ? 'helm' : c.kind === 'upperBody' ? 'plate' : 'greave';
    const [x,y,w,h] = STONE[c.enemyType + part];
    const scale = c.enemyType === 'boss' ? .92 : .69;
    // Settle on the supporting surface even at an oblique rest angle.
    const extent = (Math.abs(sin(c.rot))*w + Math.abs(cos(c.rot))*h) * scale/2;
    ctx.save();
    ctx.translate(round(c.x),round(c.grounded ? c.y+7-extent : c.y));
    ctx.rotate(c.rot);
    ctx.scale(scale,scale);
    ctx.globalAlpha = Math.min(c.grounded ? .77 : 1,c.life ?? 1);
    ctx.drawImage(Assets.images.stone,x,y,w,h,-w/2,-h/2,w,h);
    ctx.restore();
  }
  function fallen(x,feet,dir,t) {
    ctx.save();
    ctx.translate(round(x),round(feet));
    ctx.scale(dir,1);
    paint(frame('greatsword','fallDeath',t),t<.1?'#ffc7af80':'');
    ctx.restore();
  }
  return {knight,enemy,signal,debris,fallen};
})();
