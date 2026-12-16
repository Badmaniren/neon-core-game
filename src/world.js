// src/world.js — Звук, генератор мира (без перекрытия Алтаря!), расчленёнка, выбитое оружие и цепи

class AudioEngine {
  constructor() { this.ctx = null; }
  init() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  slash(step = 1, pitchMod = 1) {
    this.init();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((step === 3 ? 140 : (step === 2 ? 260 : 210)) * pitchMod, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.15);
  }
  goreHit(isHeavy = false) {
    this.init();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = isHeavy ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(isHeavy ? 95 : 145, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.18);
    gain.gain.setValueAtTime(isHeavy ? 0.36 : 0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.19);
  }
  boneSnap() {
    this.init();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.09);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.1);
  }
  woodBreak() {
    this.init();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.12);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.13);
  }
  chainClink() {
    this.init();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1350 + Math.random() * 350, now);
    osc.frequency.exponentialRampToValueAtTime(650, now + 0.06);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.07);
  }
  thunder() {
    this.init();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.22);
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.23);
  }
  parryClang() {
    this.init();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(1560, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.3);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.32);
  }
  jump() {
    this.init();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(360, now + 0.09);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.1);
  }
  step() {
    this.init();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(90 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.045);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.05);
  }
  dash() {
    this.init();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.13);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.14);
  }
}
window.sfx = new AudioEngine();

window.RELIC_POOL = [
  {
    id: 'daggers', name: 'Клинки Ворона',
    desc: 'Кинжалы ускоряют удары и вызывают кровотечение. Шанс критического удара растёт на 15 п. п.',
    available: p => p.weaponType !== 'daggers' || p.critChance < 1,
    apply(p) {
      p.weaponType = 'daggers';
      p.atkSpeedMult = Math.max(0.56, p.atkSpeedMult * 0.62);
      p.critChance = Math.min(1, p.critChance + 0.15);
      p.swordColor = '#a8e6ff';
    }
  },
  {
    id: 'hammer', name: 'Молот Титана',
    desc: 'Тяжёлые удары наносят на 50% больше урона, дробят кости и могут обезоружить врага.',
    apply(p) {
      p.weaponType = 'hammer';
      p.dmg = Math.round(p.dmg * 1.5);
      p.rangeBonus = Math.min(44, p.rangeBonus + 22);
      p.atkSpeedMult = Math.min(1.35, p.atkSpeedMult * 1.18);
      p.swordColor = '#ff9d2e';
    }
  },
  {
    id: 'cleaver', name: 'Клеймор палача',
    desc: 'Длинный меч увеличивает урон на 30% и позволяет задеть несколько целей одним взмахом.',
    apply(p) {
      p.weaponType = 'greatsword';
      p.dmg = Math.round(p.dmg * 1.3);
      p.rangeBonus = Math.min(44, p.rangeBonus + 18);
      p.swordColor = '#f5efe6';
    }
  },
  {
    id: 'shock', name: 'Грозовой пепел',
    desc: 'Парирование и третий удар серии поражают ближайших врагов цепной молнией.',
    available: p => !p.chainLightning,
    apply(p) { p.chainLightning = true; p.swordColor = '#91dfed'; }
  },
  {
    id: 'vamp', name: 'Кровавый клык',
    desc: 'Каждый поверженный враг восстанавливает 8 единиц здоровья.',
    apply(p) { p.vampOnKill += 8; p.swordColor = '#ff5065'; }
  },
  {
    id: 'poise', name: 'Корни скалы',
    desc: 'Максимум здоровья растёт на 35. Промах тяжёлым ударом больше не выводит из равновесия.',
    apply(p) { p.noOverswing = true; p.maxHp += 35; p.hp += 35; }
  }
];

window.WORLD = {
  FLOOR_Y: 435,
  roomIndex: 1,
  roomWidth: 2200,
  platforms: [],
  enemies: [],
  corpses: [],        // Отрубленные половины тел, головы и конечности с физикой!
  droppedWeapons: [], // Выбитое из рук врагов оружие, за которым они ползут!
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
  portal: null,
  bgPillars: []
};

window.spawnParticles = function(x, y, color, count = 12, speed = 220, gravity = 540) {
  const available = Math.min(count, 340 - WORLD.particles.length);
  for (let i = 0; i < available; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = (0.3 + Math.random() * 0.85) * speed;
    WORLD.particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 65,
      size: 3 + Math.floor(Math.random() * 4),
      color, gravity,
      life: 0.35 + Math.random() * 0.4,
      maxLife: 0.75
    });
  }
};

window.addFloatText = function(x, y, text, color = '#f5efe6', big = false) {
  if (WORLD.floatTexts.length >= 28) WORLD.floatTexts.shift();
  // Stack messages from the same impact instead of drawing one over another.
  for (let i = WORLD.floatTexts.length - 1; i >= 0; i--) {
    const other = WORLD.floatTexts[i];
    if (Math.abs(other.x - x) < 52 && Math.abs(other.y - y) < 15) y = other.y - 16;
  }
  WORLD.floatTexts.push({ x, y, text, color, big, vy: -55, life: 0.9 });
};

window.spawnLightningBolt = function(x1, y1, x2, y2) {
  const segments = 7;
  const points = [{ x: x1, y: y1 }];
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    points.push({
      x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * 30,
      y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * 30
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
    nodes.push({ x: anchorX, y: anchorY + i * 12, vx: 0 });
  }
  WORLD.chains.push({ anchorX, anchorY, nodes });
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
  W.bgPillars = [];
  W.torches = [];
  W.chains = [];
  W.chandeliers = [];
  W.barrels = [];
  W.lootOrbs = [];
  W.shockwaves = [];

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
    W.bgPillars.push({ x, w: 58, h: 520 });
    W.torches.push({ x: x + 29, y: fy - 145, flicker: Math.random() * 10 });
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
    const lane = (start, end) => {
      const count = Math.floor((end - start) / 350);
      const spacing = (end - start) / count;
      for (let i = 0; i < count; i++) {
        let pattern = Math.floor(random() * 3);
        if (pattern === last && repeats >= 2) pattern = (pattern + 1 + Math.floor(random() * 2)) % 3;
        repeats = pattern === last ? repeats + 1 : 1;
        last = pattern;
        const x = Math.floor(start + i * spacing + random() * (spacing - 350));
        const enemy = (dx, height) => W.enemies.push(createEnemyObj(randomType(random), x + dx, fy - height, num));
        const ledge = (dx, height, w) => W.platforms.push({ x: x + dx, y: fy - height, w, h: 22, type: 'plat' });
        const barrel = (dx, height) => W.barrels.push({ x: x + dx, y: fy - height - 32, w: 26, h: 32, hp: 1 });
        const lamp = (dx, height) => W.chandeliers.push({ x: x + dx, y: fy - height, anchorY: 10, vy: 0, state: 'hanging' });
        if (pattern === 0) {
          ledge(0, stepHeight, 192);
          ledge(96, 2 * stepHeight, 160);
          lamp(95, 270);
          enemy(80, stepHeight);
          barrel(20, 0);
        } else if (pattern === 1) {
          W.platforms.push({ x: x + 32, y: fy - columnHeight, w: 48, h: columnHeight, type: 'wall' });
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
  }

  if (player) {
    player.x = 110;
    player.y = fy - player.h;
    if (window.resetScarf) window.resetScarf();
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
    grounded: !isWraith, alert: false, connected: false, weapon: null,
    vx: 0, vy: 0,
    hp: maxHp, maxHp,
    dmg: Math.round((isBoss ? 32 : (isWarden ? 24 : 15)) * (1 + (level - 1) * 0.18)),
    facing: -1,
    state: 'chase',
    timer: 0,
    atkCooldown: 0.4,
    atkDuration: 0.35,
    flashTimer: 0,
    stepPhase: Math.random() * 6,
    // АНАТОМИЧЕСКИЕ СОСТОЯНИЯ И РАНЫ ВРАГА:
    wounds: [],        // Массив ран на теле [{ rx, ry, type: 'cut'|'gut'|'crush' }]
    gutsSpilled: false,// Вспорот живот — свисают физические петли кишок!
    gutNodes: [],      // Точки верёвки кишок
    legBroken: false,  // Перебита нога молотом -> ползёт по полу!
    disarmed: false,   // Оружие выбито из рук -> пытается добежать/доползти до меча!
    bleedTimer: 0
  };
}
