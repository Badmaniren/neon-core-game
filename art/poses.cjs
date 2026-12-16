// Original key poses. The root is at the feet. Coordinates are authored
// at the guard's height and scaled by each character's proportions.
const { sin, cos, PI } = Math;
const TAU = PI * 2;
function mix(a, b, t) { return a + (b - a) * t; }
function keyframes(keys, time) {
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i-1], b = keys[i];
    if (time > b[0]) continue;
    const t = (time-a[0]) / (b[0]-a[0]);
    const ease = t*t*(3-2*t);
    return a.slice(1).map((v, j) => mix(v, b[j+1], ease));
  }
  return keys.at(-1).slice(1);
}

// time, hip X, hip Y, lean, leading hand X/Y, blade angle, head pitch.
// Contact is at 42% for each swing, matching updateActions.
const SWINGS = [
  [
    [0, 0,-26, 2, 12,-27, 0.38, 0],
    [0.20,-4,-25,-3,-9,-55,-2.68,-0.13],
    [0.31,-2,-26, 2, 8,-56,-1.38,-0.08],
    [0.42, 3,-24, 7,27,-35, 0.04, 0.14],
    [0.56, 6,-21, 9,24,-24, 0.23, 0.24],
    [0.77, 3,-22, 6,20,-25, 0.29, 0.12],
    [1, 0,-26, 2,12,-27, 0.38, 0]
  ],
  [
    [0,0,-26,2,12,-27,0.38,0],
    [0.21,-4,-20,4, 5,-23,0.24,0.2],
    [0.42,4,-25,6,26,-32,-0.24,0],
    [0.57,5,-28,4,19,-54,-1.24,-0.18],
    [0.72,4,-27,1, 7,-56,-2.03,-0.15],
    [0.89,1,-26,1,15,-40,-0.53,0],
    [1,0,-26,2,12,-27,0.38,0]
  ],
  [
    [0,0,-26,2,12,-27,0.38,0],
    [0.16,-6,-28,-3,-9,-57,-3.27,-0.24],
    [0.28,-5,-29,0,1,-62,-2.14,-0.17],
    [0.42,6,-23,9,29,-31,0.03,0.25],
    [0.55,7,-16,10,22,-18,0.11,0.38],
    [0.78,6,-18,9,23,-20,0.17,0.31],
    [1,0,-26,2,12,-27,0.38,0]
  ]
];

function stride(t) {
  // The planted foot moves backwards at the speed of the ground.
  const u = t % 1;
  if (u <= .39) return [17 - 34 * u / .39, -1];
  return keyframes([[.39,-17,-1], [.6,-21,-15], [.82,7,-10], [1,17,-1]], u);
}

function pose(kind, action, t) {
  const phase = t * TAU;
  const wave = sin(phase);
  const light = kind === 'stalker';
  const spectral = kind === 'wraith';
  const heavy = kind === 'boss' || kind === 'warden';
  const q = {
    x: 0, y: -26, lean: light ? 6 : 2, pitch: light ? .16 : 0,
    lift: wave * 1.4, hand: [12, -27], other: [15, -30], angle: .38,
    back: [-11,-1], front: [10,-1], wind: .12,
    wave, phase, action, hidden: false
  };
  if (heavy) Object.assign(q, { hand: [13,-31], angle: -1.26, lean: 1, other: [17,-37] });
  if (light) Object.assign(q, { hand: [9,-24], angle: .59, other: [22,-30] });
  if (spectral) Object.assign(q, { y:-30 + wave*3, lean: 4, angle: -.54, hand:[11,-30], other:[18,-44] });
  switch (action) {
    case 'run':
      q.lift = cos(phase*2+.55)*2;
      q.y = -24 + q.lift;
      q.lean = light ? 10 : 7;
      q.pitch = .12;
      q.wind = .94;
      q.front = stride(t);
      q.back = stride(t+.5);
      q.hand = heavy ? [10,-32+wave*3] : [-11+wave*10,-29+q.lift-wave*2];
      q.other = [17-wave*11,-32+q.lift-wave*5];
      q.angle = heavy ? -1.94+wave*.08 : 2.85+wave*.13;
      if (spectral) {
        q.y = -31+wave*3;
        q.hand = [11,-26+wave*4];
        q.angle = .21;
      }
      break;
    case 'rise':
    case 'fall': {
      const up = action === 'rise';
      q.y = up ? -28 : -26;
      q.front = up ? [10,-13] : [9,-5];
      q.back = up ? [-13,-5] : [-15,-13];
      q.lean = up ? 5 : 2;
      q.pitch = up ? -.2 : .2;
      q.wind = up ? .44 : .64;
      q.hand = up ? [-14,-33] : [-16,-43];
      q.other = up ? [18,-48] : [20,-42];
      q.angle = up ? 2.64 : 3.67;
      q.lift = wave;
      break;
    }
    case 'wall':
      Object.assign(q, { x:-4, y:-24, lean:4, front:[12,-18], back:[10,-3], wind:.53,
        hand:[14,-41], other:[15,-57], angle:-1.72, hidden:true });
      break;
    case 'hang':
      Object.assign(q, { x:-1, y:-20, lean:0, front:[11,-11], back:[-5,-1], wind:.16,
        hand:[16,-58], other:[13,-58], angle:-1.7, hidden:true, pitch:-.17 });
      break;
    case 'roll':
      Object.assign(q, { x:-6, y:-22, lean:2, front:[8,-12+4*wave], back:[-6,-11-wave*4],
        wind:.91, hand:[12,-27+wave*3], other:[13,-31], hidden:true, pitch:.54, lift:8 });
      break;
    case 'flip':
      Object.assign(q, { x:-5, y:-30, lean:4, front:[11,-18+wave*5], back:[-6,-11-wave*5], wind:.7,
        hand:[8,-26], other:[14,-38], hidden:true, pitch:.35, lift:2 });
      break;
    case 'knockdown':
      Object.assign(q, { x:0, y:-24, lean:-4, front:[6,-1], back:[-4,-4],
        hand:[-10,-25], other:[9,-22], wind:.6*(1-t), hidden:true, pitch:-.08, lift:0 });
      break;
    case 'skid':
      Object.assign(q, { x:-3, y:-18, lean:-6, pitch:.12, front:[20,-1], back:[-7,-1],
        hand:[3,-21], other:[12,-33], angle:.17, wind:.72 });
      break;
    case 'parry':
      Object.assign(q, { x:-3, y:-21, lean:3, pitch:.16, front:[16,-1], back:[-13,-1],
        hand:[14,-33], other:[17,-34], angle:-1.34, wind:.24 });
      break;
    case 'wounded':
      Object.assign(q, { x:-4, y:-21, lean:-7, pitch:-.26, front:[12,-2], back:[-11,-1],
        hand:[-16,-24], other:[5,-30], angle:2.82, wind:.42 });
      break;
    case 'stun':
    case 'crawl':
      Object.assign(q, { x:-3, y:-15+wave, lean:10, pitch:.5, front:[11,-1], back:[-16,-1],
        hand:[12,-14], other:[17,-10], angle:heavy ? -.24 : 0, wind:.1, lift:4 });
      break;
    case 'plunge':
      Object.assign(q, { y:-28, lean:3, pitch:.33, front:[10,-8], back:[-9,-6],
        hand:[14,-38], other:[14,-33], angle:1.51, wind:.79 });
      break;
    case 'windup':
    case 'strike': {
      const charging = action === 'windup';
      const k = charging ? t : 1-t;
      q.x = charging ? -4*t : 6*k;
      q.y = -25 + k*4;
      q.lean = charging ? 1-4*t : 2+7*k;
      q.front = [14, -1]; q.back = [-15,-1];
      q.lift = 0; q.wind = k*.75; q.pitch = charging ? -.12*t : .26*k;
      q.hand = charging ? [mix(11,-10,t), mix(-29,-54,t)] : [13+k*13,-27-k*5];
      q.other = charging ? [17,-39] : [12,-24];
      q.angle = charging ? mix(heavy ? -1.26 : .2,-2.63,t) : mix(-.12,heavy ? .12 : .49,t);
      break;
    }
    case 'swing1':
    case 'swing2':
    case 'swing3': {
      const [x,y,lean,hx,hy,angle,pitch] = keyframes(SWINGS[Number(action.at(-1))-1],t);
      Object.assign(q,{ x,y,lean,hand:[hx,hy],angle,pitch,lift:0,wind:.3+.6*sin(PI*t),
        front:[11+7*sin(PI*t),-1],back:[-12,-1], other:[hx-cos(angle)*5,hy-sin(angle)*5] });
      break;
    }
  }
  return q;
}

const heroActions = { idle:10, run:12, rise:4, fall:4, wall:3, hang:4, roll:16, flip:16, knockdown:6, skid:2, parry:3,
  wounded:2, stun:4, plunge:3, swing1:13, swing2:13, swing3:13 };
const enemyActions = {idle:8,run:10,rise:3,fall:3,windup:8,strike:6,stun:3,wounded:2,crawl:3};
module.exports = { pose, heroActions, enemyActions };
