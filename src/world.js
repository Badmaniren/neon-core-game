// Shared world state and room generation.
// Cosmetic particles must never change the next drop, crit or room choice.
let fxSeed = 701;
function fxRandom() {
  fxSeed = fxSeed * 16807 % 2147483647;
  return fxSeed / 2147483647;
}


window.WORLD = {
  FLOOR_Y: 435,
  roomIndex: 1,
  roomWidth: 2200,
  platforms: [],
  enemies: [],
  corpses: [],
  droppedWeapons: [],
  wisps: [],
  echoes: [],
  fissures: [],
  relicFx: [],
  particles: [],
  bloodStains: [],
  lightningBolts: [],
  torches: [],
  floatTexts: [],
  chains: [],
  chandeliers: [],
  barrels: [],
  lootOrbs: [],
  shockwaves: [],
  shrine: null,
  portal: null
};

window.spawnParticles = function(x, y, color, count = 12, speed = 220, gravity = 540) {
  const available = Math.min(count, 340 - WORLD.particles.length);
  for (let i = 0; i < available; i++) {
    const ang = fxRandom() * Math.PI * 2;
    const spd = (0.3 + fxRandom() * 0.85) * speed;
    WORLD.particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 65,
      size: 3 + Math.floor(fxRandom() * 4),
      color, gravity,
      life: 0.35 + fxRandom() * 0.4,
      maxLife: 0.75
    });
  }
};

// Short directional metal sparks leave the silhouette readable. They
// share the particle budget and never consume combat randomness.
function strikeSparks(x,y,dir,kind) {
  const block=kind==='parry', hammer=kind==='hammer', light=kind==='daggers';
  const count=block ? 11 : hammer ? 8 : light ? 4 : 6;
  for (let i=0;i<count && WORLD.particles.length<340;i++) {
    const angle=(fxRandom()-.55)*(block ? 4.8 : hammer ? 3.6 : 2.7);
    const speed=110+fxRandom()*(block ? 330 : 215);
    const life=(block ? .18 : light ? .08 : .13)+fxRandom()*.09;
    const color=block ? '#87edff' : hammer ? '#ff9b32' : light ? '#b9e8ff' : '#ffdb94';
    WORLD.particles.push({x,y,vx:dir*Math.cos(angle)*speed,vy:Math.sin(angle)*speed-35,
      life,maxLife:life,gravity:480,size:1,streak:true,color:i%3 ? color : '#fffce2'});
  }
}

window.addFloatText = function(x, y, text, color = '#f5efe6', big = false) {
  const font=big ? 'bold 14px sans-serif' : 'bold 12px sans-serif';
  const oldFont=ctx.font;
  ctx.font=font;
  const width=Math.ceil(ctx.measureText?.(text).width ?? text.length*(big?10:9))+8;
  ctx.font=oldFont;
  // Reserve the band directly above heads for HP and the parry diamond.
  // Measure Cyrillic captions once, then stack with the same rise speed.
  const nearView=x>=cam.x-32 && x<=cam.x+W+32;
  const minX=cam.x+width/2+4, maxX=cam.x+W-width/2-4;
  const baseline=y-24;
  const nearSide=x-cam.x<204 || x-cam.x>W-224;
  const top=cam.y+(nearSide?69:22);
  let chosen;
  for (let row=0;row<9 && !chosen;row++) {
    const py=baseline-row*18;
    if (py<top && row>0) break;
    for (const shift of [0,-1,1]) {
      let px=x+shift*(width/2+37);
      if (nearView) px=Math.max(minX,Math.min(maxX,px));
      const busy=WORLD.floatTexts.some(other=>Math.abs(other.y-py)<17 &&
        Math.abs(other.x-px)<(other.width+width)/2);
      if (!busy) {chosen={x:px,y:py};break;}
    }
  }
  if (!chosen) return;
  if (WORLD.floatTexts.length >= 28) WORLD.floatTexts.shift();
  WORLD.floatTexts.push({ ...chosen, text, color, big, font, width, vy: -50, life: .8 });
};

window.spawnLightningBolt = function(x1, y1, x2, y2) {
  const segments = 7;
  const points = [{ x: x1, y: y1 }];
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    points.push({
      x: x1 + (x2 - x1) * t + (fxRandom() - 0.5) * 30,
      y: y1 + (y2 - y1) * t + (fxRandom() - 0.5) * 30
    });
  }
  points.push({ x: x2, y: y2 });
  if (WORLD.lightningBolts.length >= 24) WORLD.lightningBolts.shift();
  WORLD.lightningBolts.push({ points, life: 0.24, maxLife: 0.24 });
  sfx.thunder();
};

window.hasLineOfSight = function(x1, y1, x2, y2) {
  return Physics.visible(x1, y1, x2, y2, WORLD.platforms);
};

function createHangingChain(anchorX, anchorY, links = 9) {
  const nodes = [];
  for (let i = 0; i < links; i++) {
    nodes.push({ x: anchorX, y: anchorY + i * 12, vx: 0, vy: 0 });
  }
  WORLD.chains.push({ anchorX, anchorY, nodes, awake: false });
}

window.generateRoom = function(num, player, random = Math.random) {
  const W = WORLD;
  W.roomIndex = num;
  W.platforms = [];
  W.enemies = [];
  W.corpses = [];
  W.droppedWeapons = [];
  W.particles = [];
  W.bloodStains = [];
  W.lightningBolts = [];
  W.floatTexts = [];
  W.torches = [];
  W.chains = [];
  W.chandeliers = [];
  W.barrels = [];
  W.lootOrbs = [];
  W.shockwaves = [];
  W.wisps = [];
  W.echoes = [];
  W.fissures = [];
  W.relicFx = [];

  const isBossRoom = (num % 3 === 0);
  // Limit the cost and walk back to a missed enemy in late rooms.
  W.roomWidth = isBossRoom ? 1300 : 2300 + Math.min(1400, (num - 1) * 160);
  const fy = W.FLOOR_Y;

  // Заранее резервируем чистую зону под Алтарь Предков в центре зала!
  const shrineX = Math.floor(W.roomWidth * 0.5);
  W.shrine = { x: shrineX, y: fy, used: false };
  W.portal = { x: W.roomWidth - 130, y: fy };

  // Пол и боковые стены
  W.platforms.push({ x: -160, y: fy, w: W.roomWidth + 320, h: 240, type: 'floor' });
  W.platforms.push({ x: -128, y: -420, w: 128, h: 1050, type: 'wall' });
  W.platforms.push({ x: W.roomWidth, y: -420, w: 128, h: 1050, type: 'wall' });

  for (let x = 140; x < W.roomWidth - 120; x += 230) {
    if (!isBossRoom || Math.abs(x + 29 - shrineX) > 350) {
      W.torches.push({ x: x + 29, y: fy - 145, flicker: fxRandom() * 10 });
    }
    createHangingChain(x + 105, 10, 8 + (x % 4));
  }

  // При vy = -575 и g = 1520 полный прыжок даёт минимум 108 px.
  // Для захвата колонны достаточно поднять плечи (50 px над ступнями).
  const stepHeight = Physics.STEP_HEIGHT;
  const columnHeight = Physics.COLUMN_HEIGHT;
  if (isBossRoom) {
    W.platforms.push({ x: 180, y: fy - stepHeight, w: 192, h: 22, type: 'plat' });
    W.platforms.push({ x: W.roomWidth - 372, y: fy - stepHeight, w: 192, h: 22, type: 'plat' });
    W.chandeliers.push({ x: 450, y: fy - 245, anchorY: 10, vy: 0, state: 'hanging' });
    W.chandeliers.push({ x: W.roomWidth - 450, y: fy - 245, anchorY: 10, vy: 0, state: 'hanging' });
    W.barrels.push({ x: 240, y: fy - 32, w: 26, h: 32, hp: 1 });
    W.barrels.push({ x: W.roomWidth - 260, y: fy - 32, w: 26, h: 32, hp: 1 });

    const bossHp = 450 + num * 140;
    W.enemies.push(createEnemyObj('boss', W.roomWidth - 280, fy, num, bossHp));
  } else {
    // Build outwards from reserved spaces, so even the widest section
    // never covers the altar or the approach to the exit.
    let last = -1;
    let repeats = 0;
    const spawns = [];
    const lane = (start, end) => {
      const count = Math.floor((end - start) / 350);
      const spacing = (end - start) / count;
      let columnEnd=0;
      for (let i = 0; i < count; i++) {
        let pattern = Math.floor(random() * 3);
        if (pattern === last && repeats >= 2) pattern = (pattern + 1 + Math.floor(random() * 2)) % 3;
        repeats = pattern === last ? repeats + 1 : 1;
        last = pattern;
        const x = Math.floor(start + i * spacing + random() * (spacing - 350));
        // Mirroring whole sections keeps the gaps, supports and spawns paired.
        // Always leave the first section facing away from the entrance.
        let mirrored = num > 1 && (start !== 300 || i > 0) && random() < .5;
        // Two inward-facing columns can trap a roll in a 94 px pocket.
        // Flip the whole second section to fit the body and braking path.
        if (pattern===1 && x+32-columnEnd<200) mirrored=true;
        const place = (dx, width = 0) => x + (mirrored ? 320 - dx - width : dx);
        const enemy = (dx, height, openBalcony=false) => {
          // Consume the same roll for every slot, including the featured one.
          // Instantiate after layout selection so mirrored widths match type.
          spawns.push({type:randomType(random),place,dx,height,openBalcony,
            afterAltar:start>shrineX});
        };
        const ledge = (dx, height, w) => W.platforms.push({ x: place(dx, w), y: fy - height, w, h: 22, type: 'plat' });
        const barrel = (dx, height) => W.barrels.push({ x: place(dx, 26), y: fy - height - 32, w: 26, h: 32, hp: 1 });
        const lamp = (dx, height) => W.chandeliers.push({ x: place(dx), y: fy - height, anchorY: 10, vy: 0, state: 'hanging' });
        if (pattern === 0) {
          ledge(0, stepHeight, 192);
          ledge(96, 2 * stepHeight, 160);
          lamp(95, 270);
          if (num > 1 && random() < .42) enemy(142, 2 * stepHeight,true);
          else enemy(80, stepHeight,true);
          barrel(20, 0);
        } else if (pattern === 1) {
          const wallX=place(32,48);
          W.platforms.push({ x: wallX, y: fy - columnHeight, w: 48, h: columnHeight, type: 'wall' });
          columnEnd=wallX+48;
          ledge(144, stepHeight, 176);
          enemy(205, stepHeight);
          barrel(165, stepHeight);
        } else {
          ledge(0, stepHeight, 256);
          lamp(128, 265);
          enemy(110, stepHeight);
          enemy(160, 0);
        }
        if (random() < 0.72) enemy(260, 0);
      }
    };
    lane(300, shrineX - 124);
    W.platforms.push({ x: shrineX - 96, y: fy - stepHeight, w: 192, h: 22, type: 'plat' });
    lane(shrineX + 124, W.roomWidth - 260);
    // A lesson in the Moon Vault, not a global increase in ghost numbers.
    // Prefer an open stepped balcony beyond the altar; a column or a
    // paired close-range ambush is not a good place to teach the drop.
    if (num===2) {
      const featured=spawns.find(s=>s.openBalcony && s.afterAltar) ||
        spawns.find(s=>s.openBalcony);
      if (featured) featured.type='wraith';
    }
    for (const slot of spawns) {
      const e=createEnemyObj(slot.type,0,fy-slot.height,num);
      e.x=slot.place(slot.dx,e.w);
      W.enemies.push(e);
    }
  }

  // Flames peeking through a solid rim would read as a hazard.
  W.torches = W.torches.filter(t => !W.platforms.some(p => p.type === 'wall' &&
    t.x > p.x - 15 && t.x < p.x + p.w + 15));
  if (player) {
    player.x = 110;
    player.y = fy - player.h;
  }
};

function randomType(random) {
  const r = random();
  return r < 0.45 ? 'stalker' : (r < 0.8 ? 'warden' : 'wraith');
}

function createEnemyObj(type, x, groundY, level, customHp = null) {
  const isBoss = type === 'boss';
  const isWarden = type === 'warden' || isBoss;
  const isWraith = type === 'wraith';

  const w = isBoss ? 56 : (isWarden ? 40 : 32);
  const h = isBoss ? 82 : (isWarden ? 62 : 54);
  const maxHp = customHp || Math.round((isWarden ? 115 : (isWraith ? 65 : 75)) * (1 + (level - 1) * 0.25));

  return {
    type,
    x, y: groundY - h, w, h,
    restY: groundY - h - 12,
    grounded: !isWraith, alert: false, connected: false, weapon: null, landingX: null,
    vx: 0, vy: 0,
    hp: maxHp, maxHp,
    dmg: Math.round((isBoss ? 32 : (isWarden ? 24 : 15)) * (1 + (level - 1) * 0.18)),
    facing: -1,
    state: 'chase',
    timer: 0,
    atkCooldown: 0.4,
    atkDuration: 0.35,
    flashTimer: 0,
    stepPhase: fxRandom() * 6,
    wounds: [],
    gutsSpilled: false,
    legBroken: false,
    disarmed: false,
    chilled: 0,
    burning: null,
    bleedTimer: 0
  };
}
