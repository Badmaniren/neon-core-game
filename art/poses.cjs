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
// Contact is pose 5 of 12 intervals. Each weapon reaches it at a different time.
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

// Daggers stay inside the shoulders during preparation. The second
// blade draws back on the thrust and crosses on the finisher.
const KNIFE_SWINGS = [
  [[0,0,-26,2,12,-27,.38,0],[.26,-4,-23,6,0,-38,-.83,.1],
   [5/12,4,-22,9,27,-35,.04,.12],[.59,5,-20,8,23,-30,.35,.17],
   [.78,2,-23,5,9,-27,.52,.08],[1,0,-26,2,12,-27,.38,0]],
  [[0,0,-26,2,12,-27,.38,0],[.24,-3,-18,7,9,-18,.24,.19],
   [5/12,4,-24,8,26,-32,-.24,.02],[.6,4,-27,5,20,-41,-1.07,-.03],
   [.79,1,-26,3,16,-34,-.51,0],[1,0,-26,2,12,-27,.38,0]],
  [[0,0,-26,2,12,-27,.38,0],[.22,-5,-24,4,-4,-49,-1.98,-.09],
   [.33,0,-25,7,12,-45,-1.08,.03],[5/12,6,-21,10,29,-31,.03,.24],
   [.56,8,-17,9,24,-23,.26,.33],[.75,3,-21,7,11,-21,.36,.16],
   [1,0,-26,2,12,-27,.38,0]]
];

function stride(t) {
  // The planted foot moves backwards at the speed of the ground.
  const u = t % 1;
  if (u <= .39) return [17 - 34 * u / .39, -1];
  return keyframes([[.39,-17,-1], [.6,-21,-15], [.82,7,-10], [1,17,-1]], u);
}

function pose(kind, action, t, gear) {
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
    case 'pushOff': {
      // The first step covers about twelve pixels. Load the front foot,
      // drive off the rear leg and carry the weapon past the near hip.
      if (!t) return pose(kind,'idle',0,gear);
      if (t===1) return pose(kind,'run',2/heroActions.run,gear);
      const [x,y,lean,fx,bx,by,hx,hy,angle,depth,pitch,wind]=keyframes([
        [0,0,-26,2,10,-11,-1,12,-27,3.52,-1,0,.12],
        [.25,-1,-23,5,10,-12,-1,9,-25,3.44,-.6,.08,.26],
        [.5,0,-21,8,8,-15,-1,5,-24,3.22,.08,.19,.48],
        [.75,0,-23,8,5,-18,-4,0,-27,3,.64,.16,.75],
        [1,0,-25,7,5,-20,-14,-4,-32,2.96,1,.12,.94]
      ],t);
      Object.assign(q,{x,y,lean,front:[fx,-1],back:[bx,by],hand:[hx,hy],
        other:[15-7*t,-30-7*t],angle,depth,pitch,wind,lift:0});
      break;
    }
    case 'touchdown': {
      // The leading sole travels with the ground for one third of a
      // stride. Let the knee fold before the scarf and weapon settle.
      if (t===1) return pose(kind,'run',4/heroActions.run,gear);
      const [x,y,lean,bx,by,hx,hy,angle,ox,oy,pitch,wind]=keyframes([
        [0,0,-24,4,-16,-11,-15,-37,3.44,21,-31,.21,.68],
        [.18,-1,-18,8,-20,-9,-18,-29,3.45,22,-23,.35,.87],
        [.36,-3,-15,11,-22,-8,-16,-24,3.14,20,-21,.45,.98],
        [.56,-2,-18,11,-21,-14,-11,-25,2.95,13,-26,.33,.98],
        [.78,0,-23,8,-6,-12,-4,-30,2.96,7,-34,.18,.97],
        [1,0,-24,7,8,-10,-2,-31,2.96,7,-36,.12,.94]
      ],t);
      Object.assign(q,{x,y,lean,back:[bx,by],front:stride(t/3),hand:[hx,hy],
        angle,other:[ox,oy],pitch,wind,lift:0,phase:phase/3,wave:sin(phase/3)});
      break;
    }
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
      if (kind==='guard') {
        // Both halves share a single apex. Vertical speed selects a pose.
        const [x,y,lean,fx,fy,bx,by,hx,hy,angle,ox,oy,pitch,wind] = keyframes([
          [0,-2,-27,7,14,-9,-12,-2,-12,-32,2.82,20,-42,-.29,.72],
          [.25,-2,-30,5,12,-15,-14,-6,-13,-35,2.64,19,-50,-.16,.56],
          [.50,0,-27,4,14,-16,-15,-12,-17,-32,2.98,21,-45,-.04,.43],
          [.74,0,-25,5,16,-11,-17,-15,-16,-36,3.42,21,-37,.19,.59],
          [1,0,-25,3,11,-3,-16,-11,-15,-37,3.44,21,-32,.21,.68]
        ],(t+(up?0:1))*.5);
        Object.assign(q,{x,y,lean,front:[fx,fy],back:[bx,by],hand:[hx,hy],other:[ox,oy],
          pitch,wind,angle,lift:0,wave:sin((up?t:1+t)*PI),phase:(up?t:1+t)*PI});
        break;
      }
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
    case 'climb': {
      if (!t) return pose(kind,'hang',0,gear);
      if (t===1) return pose(kind,'rise',1,gear);
      // Pull with the elbows, bring the knee over the lip, then let go.
      // At takeoff the edge is 58 px above the feet. Follow the ascent
      // until the trailing hand can clear it and reach back for the blade.
      const ledge=-58+94*t*(2-t);
      const [x,y,lean,fx,fy,bx,by,hx,hy,ox,oy,pitch,wind]=keyframes([
        [0,-1,-20,0,11,-11,-5,-1,16,-58,13,-58,-.17,.16],
        [.13,-3,-23,3,10,-16,-7,-4,15,-35,14,-35,-.06,.22],
        [.25,-4,-20,7,10,-22,-9,-8,14,-17,16,-17,.16,.32],
        [.33,-4,-14,9,16,-20,-12,-12,13,-7,19,-13,.34,.45],
        [.40,-2,-12,10,19,-15,-16,-13,13,-4,24,-22,.42,.55],
        [.53,0,-16,11,18,-10,-20,-14,4,-12,26,-32,.29,.7],
        [.66,1,-22,9,15,-12,-19,-17,-9,-20,25,-40,.11,.73],
        [.82,0,-26,6,14,-16,-16,-15,-16,-27,22,-46,-.02,.58],
        [1,0,-27,4,14,-16,-15,-12,-17,-32,21,-45,-.04,.43]
      ],t);
      Object.assign(q,{x,y,lean,front:[fx,fy],back:[bx,by],pitch,wind,lift:0,
        hand:[hx,t<=.4?Math.min(-3,ledge):hy],other:[ox,t<=.27?ledge:oy],
        hidden:t<.73,angle:2.6+t*.38,depth:Math.min(1,(t-.67)*4)});
      break;
    }
    case 'airDash':
      Object.assign(q, { x:-4, y:-26, lean:13, front:[13,-15+4*t], back:[-23,-20+6*t],
        wind:.98, hand:[-10,-27], other:[26,-36], angle:3.2-t*.34, pitch:.32, lift:2 });
      break;
    case 'brace': {
      // World-space palm at the face of a column (body half width is 16).
      // The elbow folds first, then the shoulders push back from the stone.
      const [x,y,lean,hy,oy,back,wind,pitch] = keyframes([
        [0,-8,-18,5,-32,-39,-23,.99,.18],
        [.25,-7,-14,3,-32,-38,-23,.84,.22],
        [.58,-8,-19,4,-32,-40,-19,.55,.1],
        [1,-6,-26,2,-34,-44,-12,.14,-.05]
      ],t);
      Object.assign(q,{x,y,lean,front:[4,-1],back:[back,-1],pitch,lift:0,wind,
        hand:[11,hy],other:[11,oy],hidden:true});
      break;
    }
    case 'land': {
      // Heel contact, deep compression, rear knee comes through, recover.
      const [x,y,lean,hx,hy,angle,off,oy,back,by,pitch,wind] = keyframes([
        [0,0,-25,3,-15,-37,3.44,21,-32,-16,-9,.21,.68],
        [.16,-1,-18,7,-17,-30,3.56,22,-17,-19,-4,.39,.79],
        [.32,-4,-12,10,-19,-21,3.17,21,-5,-20,-1,.46,.69],
        [.53,-4,-16,7,-11,-24,3.33,22,-12,-18,-1,.3,.49],
        [.74,-2,-22,4,6,-27,3.05,18,-23,-14,-1,.12,.27],
        [1,0,-26,2,12,-27,3.52,15,-30,-11,-1,0,.12]
      ],t);
      Object.assign(q,{x,y,lean,front:[11,-1],back:[back,by],pitch,lift:0,wind,
        hand:[hx,hy],other:[off,oy],angle,depth:mix(1,-1,Math.min(1,Math.max(0,(t-.57)/.42)))});
      break;
    }
    case 'flip': {
      // Pushing off the wall, fold tighter through the apex and extend
      // the leading leg as the upper body opens up again.
      const [fx,fy,bx,by,lean,pitch,hx,hy] = keyframes([
        [0,11,-9,-17,-3,5,-.23,12,-38],
        [.2,10,-14,-14,-9,8,.19,15,-28],
        [.49,4,-19,-7,-18,8,.47,11,-22],
        [.77,6,-17,-6,-12,7,.39,13,-28],
        [1,10,-12,-15,-6,4,-.14,-12,-34]
      ],t);
      Object.assign(q,{x:-4,y:-30,lean,pitch,front:[fx,fy],back:[bx,by],wind:.74,
        hand:[hx,hy],other:[14,-35],hidden:true,lift:0,rotationAngle:phase-.62*wave});
      break;
    }
    case 'knockdown':
      Object.assign(q, { x:0, y:-24, lean:-4, front:[6,-1], back:[-4,-4],
        hand:[-10,-25], other:[9,-22], wind:.6*(1-t), hidden:true, pitch:-.08, lift:0 });
      break;
    case 'skid': {
      const [x,y,lean,front,back,hx,hy,angle,wind] = keyframes([
        [0,0,-23,3,14,-10,-5,-29,2.87,.97],
        [.24,-2,-19,-4,20,-6,-1,-25,3.33,.86],
        [.52,-5,-16,-8,23,-10,5,-20,3.11,.62],
        [.78,-3,-20,-4,16,-12,10,-24,3.34,.32],
        [1,0,-26,2,10,-11,12,-27,3.52,.12]
      ], t);
      Object.assign(q, {x,y,lean,front:[front,-1],back:[back,-1],hand:[hx,hy],
        angle,wind,other:[14,-32],pitch:.15,lift:0,depth:mix(1,-1,Math.min(1,Math.max(0,(t-.29)/.57)))});
      break;
    }
    case 'parry': {
      const [x,y,lean,hx,hy,angle,pitch,wind]=keyframes([
        [0,-2,-24,1,16,-29,-.89,.08,.28],
        [.24,-4,-20,3,18,-34,-1.31,.19,.48],
        [.52,-5,-19,3,15,-35,-1.46,.21,.39],
        [.76,-2,-21,5,20,-32,-1.18,.1,.26],
        [1,0,-25,3,15,-29,-.7,.04,.16]
      ],t);
      Object.assign(q,{x,y,lean,hand:[hx,hy],other:[hx-2,hy+6],angle,pitch,wind,
        front:[16,-1],back:[-13,-1],lift:0});
      break;
    }
    case 'wounded': {
      const [x,y,lean,pitch,fx,fy,hx,hy,angle,wind]=keyframes([
        [0,-4,-25,-9,-.34,15,-7,-18,-32,3.12,.51],
        [.5,-6,-18,-5,-.13,12,-2,-17,-24,2.91,.34],
        [1,-2,-22,2,.14,11,-1,-12,-27,2.98,.24]
      ],t);
      Object.assign(q,{x,y,lean,pitch,front:[fx,fy],back:[-11,-1],hand:[hx,hy],
        other:[x+11,y-9],angle,wind,lift:0});
      break;
    }
    case 'fallDeath': {
      // Weight transfers to the rear knee. The gauntlet catches the fall.
      const [x,y,lean,pitch,fx,bx,hx,hy,ox,oy,wind]=keyframes([
        [0,-3,-25,-7,-.3,10,-13,-13,-30,9,-34,.63],
        [.26,-7,-18,-3,-.18,15,-11,-6,-14,9,-31,.55],
        [.46,-6,-11,4,.23,12,-14,5,-7,14,-22,.42],
        [.65,-3,-10,11,.51,13,-15,19,-5,19,-14,.31],
        [1,-3,-9,12,.7,14,-17,20,-4,19,-8,.07]
      ],t);
      Object.assign(q,{x,y,lean,pitch,front:[fx,-1],back:[bx,-1],hand:[hx,hy],
        other:[ox,oy],wind,lift:0,hidden:true});
      break;
    }
    case 'stun':
    case 'crawl':
      Object.assign(q, { x:-3, y:-15+wave, lean:10, pitch:.5, front:[11,-1], back:[-16,-1],
        hand:[12,-14], other:[17,-10], angle:heavy ? -.24 : 0, wind:.1, lift:4 });
      break;
    case 'plunge':
      Object.assign(q, { y:-28, lean:3, pitch:.33, front:[10,-8], back:[-9,-6],
        hand:[14,-38], other:[14,-33], angle:1.51, wind:.79 });
      break;
    case 'windup': {
      // Show the loaded weapon long enough to read it. The last frame
      // starts the cut while the tell is still up. A wraith draws straight
      // back for a level thrust instead of lifting its blade like an axe.
      if (!t) return pose(kind,'idle',0,gear);
      const load=keyframes(spectral ? [
        [0,0,-30,4,11,-30,-.54,0],
        [.44,-5,-31,1,-6,-40,-.19,-.12],
        [.82,-8,-32,2,-10,-38,-.03,.02],
        [1,-2,-31,9,7,-38,-.03,.08]
      ] : light ? [
        [0,0,-26,6,9,-24,.59,.16],
        [.36,-3,-18,8,9,-24,-.1,.28],
        [.65,-6,-20,3,-5,-46,-1.94,-.2],
        [.85,-6,-20,3,-9,-49,-2.46,-.18],
        [1,0,-23,8,14,-49,-.9,.12]
      ] : [
        [0,0,-26,1,13,-31,-1.26,0],
        [.36,-4,-22,-2,0,-43,-1.83,-.1],
        [.7,-7,-21,-3,-10,-54,-2.67,-.18],
        [.86,-6,-22,-2,-8,-55,-2.58,-.13],
        [1,-1,-25,5,11,-53,-1.09,.08]
      ],t);
      const [x,y,lean,hx,hy,angle,pitch]=load;
      const other=heavy ? [hx-9*cos(angle),hy-9*sin(angle)] : [17,-37];
      Object.assign(q,{x,y,lean,hand:[hx,hy],angle,pitch,other,lift:0,wind:.22+.5*t,
        back:[-11-6*Math.min(t*3,1),-1],front:[10+6*t,-1]});
      break;
    }
    case 'strike': {
      const k=1-t;
      q.x = 6*k;
      q.y = -25 + k*4;
      q.lean = 2+7*k;
      q.front = [14, -1]; q.back = [-15,-1];
      q.lift = 0; q.wind = k*.75; q.pitch = .26*k;
      q.hand = [13+k*13,-27-k*5];
      q.other = [12,-24];
      q.angle = mix(-.12,.49,t);
      if (spectral) {
        const [x,lean,hx,hy,angle]=keyframes([
          [0,5,10,28,-38,-.03],[.22,7,11,31,-38,-.03],
          [.43,6,9,26,-38,.04],[.72,2,4,14,-30,.27],[1,0,4,11,-30,-.54]
        ],t);
        Object.assign(q,{x,y:-30,lean,hand:[hx,hy],angle,other:[7,-42],pitch:.15*k});
      } else if (kind==='warden') {
        const [x,y,lean,hx,hy,angle]=keyframes([
          [0,5,-22,9,25,-32,-.12],[.23,7,-20,10,25,-29,.07],
          [.45,6,-17,9,22,-28,.11],[.69,4,-19,6,19,-28,0],[1,0,-26,1,13,-31,-1.26]
        ],t);
        Object.assign(q,{x,y,lean,hand:[hx,hy],angle,other:[hx-10*cos(angle),hy-10*sin(angle)]});
      } else if (kind === 'boss') {
        // The lower edge of the maul touches the ground in the middle
        // two frames. Its centre is 64 local pixels ahead of the feet.
        const [x,y,lean,hx,hy,angle,pitch] = keyframes([
          [0,4,-25,7,24,-34,-.14,.17],
          [.4,7,-20,10,23,-25,.21,.31],
          [.6,6,-19,10,23,-25,.21,.32],
          [.82,3,-22,4,20,-28,.04,.16],
          [1,0,-26,1,13,-31,-1.26,0]
        ],t);
        Object.assign(q,{x,y,lean,hand:[hx,hy],angle,pitch,other:[hx-8,hy-2]});
      }
      break;
    }
    case 'swing1':
    case 'swing2':
    case 'swing3': {
      const step=Number(action.at(-1))-1;
      const tables=gear==='daggers' ? KNIFE_SWINGS : SWINGS;
      const [x,y,lean,hx,hy,angle,pitch] = keyframes(tables[step],t);
      Object.assign(q,{ x,y,lean,hand:[hx,hy],angle,pitch,lift:0,wind:.3+.6*sin(PI*t),
        front:[11+7*sin(PI*t),-1],back:[-12,-1], other:[hx-cos(angle)*5,hy-sin(angle)*5] });
      if (gear==='daggers') {
        const [ox,oy,a]=keyframes([
          [0,15,-36,-.86],[.23,18,-42,-.56],
          [5/12,step===2?27:4,step===2?-41:-44,step===2?.44:-1.28],
          [.58,step===2?30:11,-38,step===2?.14:-1.04],[1,15,-36,-.86]
        ],t);
        q.offHand=[ox,oy];
        q.offAngle=a;
      }
      if (gear==='hammer') {
        // Load the rear leg, let the head lag the hands, then sink into
        // the follow-through. Both hands remain on the haft.
        const [shift,sink,drag]=keyframes([
          [0,0,0,0],[.21,-4,3,step===1?.04:-.27],
          [5/12,0,0,0],[.56,1,3,step===1?0:-.1],
          [.76,0,2,step===1?0:-.08],[1,0,0,0]
        ],t);
        q.x+=shift;
        q.y+=sink;
        q.angle+=drag;
        q.hand[1]=Math.min(hy,-14-44*Math.max(0,sin(q.angle)));
        q.other=[hx-10*cos(q.angle),q.hand[1]-10*sin(q.angle)];
        q.back=[-15,-1];
      }
      break;
    }
  }
  return q;
}

const heroActions = { idle:10, pushOff:5, run:12, touchdown:8, rise:4, fall:4, wall:3, hang:4, climb:16, roll:15, plant:9, strideOut:6,
  airDash:5, flip:16, knockdown:6, skid:8, brace:7, land:8, parry:5,
  wounded:3, stun:4, plunge:3, swing1:13, swing2:13, swing3:13, fallDeath:8 };
const enemyActions = {idle:8,run:10,rise:3,fall:3,windup:8,strike:6,stun:3,wounded:2,crawl:3};
module.exports = { pose, heroActions, enemyActions };
