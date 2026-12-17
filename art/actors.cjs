const { Surface, pen } = require('./raster.cjs');
const { ink, bronze, red, blue, families, leg, arm, shoulderPlate, torso } = require('./armor.cjs');
const head = require('./heads.cjs');
const weapon = require('./arms.cjs');
const { pose } = require('./poses.cjs');
const roll = require('./roll.cjs');
const { sin } = Math;

function mantle(s,q,x,y,m,kind) {
  const length = kind==='stalker'?22:kind==='boss'?53:41;
  const dx=-(16+25*q.wind + q.wave*3);
  const dy=Math.min(-y-3,length*(1-q.wind*.54));
  const g=pen(s,x,y);
  g.poly(ink,-1,-3,6,2,1,dy-4,-5,dy-10,-8,dy-1,-14,dy-9,dx+3,dy-1,dx+2,dy-8,
    dx-9,dy-6,dx+3,dy-17,-10,3);
  g.poly(m[1],-2,-3,5,6,1,dy-7,-5,dy-14,-9,dy-5,dx+12,dy-13,dx+3,dy-4,dx+5,dy-12,
    dx-5,dy-8,dx+8,dy-16,-8,3);
  g.poly(m[2],-3,-2,-4,8,-12,dy-9,dx+3,dy-3,dx+13,dy-18,dx+11,dy-10,dx-6,dy-7,dx+1,dy-13,-9,4);
  g.poly(m[3],-5,-1,-10,12,dx+6,dy-13,dx-7,dy-6,dx+3,dy-17,-10,2);
  g.path(m[4],-3,-1,-8,1,dx+1,dy-14,dx-6,dy-8);
  g.path(m[2],-6,2,-7,10,-11,dy-10,-13,dy-7);
  g.line(m[1],dx+3,dy-9,dx+7,dy-12);
  if(kind!=='stalker') {
    g.path(bronze[2],dx+2,dy-13,dx+7,dy-14,dx+11,dy-9,dx+17,dy-14);
    g.dot(bronze[4],dx+8,dy-13);
  }
}

function scarf(s,q,x,y) {
  const g=pen(s,x,y);
  let last=[1,0], thick=6;
  for (let j=1;j<=21;j++) {
    const t=j/21;
    const k=1-q.wind;
    const dx=-(30+35*q.wind)*t+sin(t*7-q.phase)*k*5*t;
    const dy=Math.min(-y-7,25*k*t*t - 10*q.wind*t + sin(t*7-q.phase)*t*5);
    const w=6-t*3+sin(t*8)*1.2;
    g.poly(red[3], ...last, dx,dy, dx,dy+w,last[0],last[1]+thick);
    g.line(red[4],...last,dx,dy);
    g.line(red[1],last[0],last[1]+thick,dx,dy+w);
    if (t>.67) g.line(red[2],last[0]+1,last[1]+thick+3,dx+1,dy+w+2);
    last=[dx,dy]; thick=w;
  }
}

function veil(s,q,x,y) {
  const g=pen(s,x,y);
  for (let i=0;i<6;i++) {
    const wave=sin(q.phase+i*2.1);
    const xx=8-i*4;
    const end=xx-13+wave*9-q.wind*16;
    const bottom=38+sin(i*7)*10+q.wave*4;
    g.poly(blue[1],xx-6,1,xx+3,4,xx+2,18,end+6,32,end,bottom,xx-5,24);
    g.poly(blue[2],xx,4,xx+3,13,end+3,31,end,bottom,xx-5,25);
    g.path(blue[i%2?3:4],xx-2,10,xx-4,21,end+1,32,end,bottom);
    g.dot(blue[4],end+wave*3,bottom+4);
    g.dot(blue[3],end-4,bottom);
  }
}

function regalia(s, q, x, y) {
  const g=pen(s,x,y);
  const arm= -29+q.wave*3;
  g.poly(ink, -10,-7,12,1,9,37,17,41,5,40,0,30,-8,37,-10,42,arm-5,40,arm,29,-24,15);
  g.poly(red[1], -12,-6,7,1,9,33,15,40,6,37,1,28,-8,32,-12,40,arm-3,39,arm+2,20);
  g.poly(red[2],-16,-3,-8,1,-20,37,arm-3,39,arm+2,20);
  g.poly(red[3],-16,-5,-21,12,arm-1,39,arm-4,38,arm,13);
  g.path(bronze[3], -16,-4,arm-4,38,-18,35,-14,38);
  g.line(bronze[4],-16,-3,-23,12);
  g.path(bronze[4],arm+2,27,arm+4,21,arm+6,27,arm+4,31,arm+2,27);
}

// Rotate the rig before rasterization. Joints are round, so rotating
// their centres suffices. Cloth is drawn separately in world space.
function tumble(body, angle, offset) {
  const pivot = pen(body,0,-offset,angle);
  const point = (x,y) => pivot.point(x,y+32);
  const project = coords => {
    const out = [];
    for (let j=0;j<coords.length;j+=2) out.push(...point(coords[j],coords[j+1]));
    return out;
  };
  return {
    point,
    dot: (x,y,c) => body.dot(...point(x,y),c),
    line: (x,y,a,b,c,n) => body.line(...point(x,y),...point(a,b),c,n),
    oval: (x,y,rx,ry,c) => body.oval(...point(x,y),rx,ry,c),
    poly: (c,...coords) => body.poly(c,...project(coords)),
    path: (c,...coords) => body.path(c,...project(coords))
  };
}

function actor(kind,action,t,gear='greatsword',disarmed=false) {
  if (action==='roll' || action==='plant' || action==='strideOut') {
    return roll(action,t,gear,mantle,scarf);
  }
  const body=new Surface(240,210,120,155);
  const f=families[kind], q=pose(kind,action,t,gear);
  action=q.action;
  const spinning = action==='flip'||action==='knockdown';
  const angle = action==='knockdown' ? -1.42 * Math.min(1, .27 + t*1.35) : q.rotationAngle;
  const s = spinning ? tumble(body,angle,action==='flip'?32:26) : body;
  const spectral=kind==='wraith', hero=kind==='guard';
  const heavy=kind==='warden'||kind==='boss';
  if (hero && !spinning) {
    q.tucked = q.y > -19;
    if (gear==='hammer' && ['idle','pushOff','run','land','skid','touchdown'].includes(action)) q.hand[1]-=4;
  }
  const m=f.plate, a=f.accent;
  if (kind==='boss' && action!=='run') {
    q.front[0]+=4; q.back[0]-=3;
    q.tucked = q.y > -23;
    if (action==='idle') { q.angle=-1.13; q.hand=[17,-27]; }
  }
  const x=q.x+q.lean, y=q.y-17+q.lift;
  const sx=x-5, sy=y+2;
  if (!hero) gear=({stalker:'cleaver',warden:'axe',boss:'maul',wraith:'ghost'})[kind];
  if (spectral) veil(s,q,x,y);
  else {
    if (kind==='boss') regalia(s,q,x,Math.min(-42,y));
    else if(!spinning) mantle(s,q,x-4,y,f.cloth,kind);
    if(hero && !spinning) scarf(s,q,x-7,y);
    leg(s,[q.x+2,q.y],q.back,f,true,kind);
  }
  if(gear==='daggers'&&!q.hidden) {
    q.other=q.offHand || [x+13,y+7];
    weapon(s,gear,q.other,q.offAngle ?? (q.action==='run'?-.64:-.86+q.wave*.1));
  }
  arm(s,[x+4,y+2],q.other,f,true,kind);
  const raised = (q.hand[1] < y-5 && action!=='hang') || action==='run' && !heavy && !spectral;
  if (raised) {
    if (!q.hidden && !disarmed) weapon(s,gear,q.hand,q.angle,q.depth);
    arm(s,[sx,sy],q.hand,f,false,kind);
  }
  if(!spectral&&q.action!=='crawl')leg(s,[q.x-3,q.y+1],q.front,f,false,kind);
  torso(s,q,f,kind);
  if(spectral) {
    s.path(blue[3],x-5,y+4,x+4,y+16,x+10,y+7);
    s.line(x+2,y+6,x+4,y+11,blue[5],2);
  }
  const hx=x+3+q.pitch*11, hy=y-(hero?12:11)+q.pitch*4;
  head(s,kind,hx,hy,q.pitch);
  const collar=pen(s,x,y);
  const c=f.cloth;
  collar.poly(c[1],-10,-5, 1,-1,10,-3,9,2,1,6,-10,1);
  collar.poly(c[3],-9,-5,0,-2,10,-3,6,1,-1,3,-8,0);
  collar.path(c[4],-9,-5,0,-2,8,-3);
  collar.line(c[2],-4,0,4,1);
  if(heavy) collar.path(a[4],-9,-2,3,5,10,-1);
  if (q.hidden && (action==='hang'||action==='wall'||action==='brace'||action==='climb')) {
    // Sheathed behind the body, leaving both hands free.
    s.line(x-13,y+10,x-19,y+30,ink,4);
    s.line(x-13,y+10,x-19,y+30,a[2],2);
    s.line(x-21,y+29,x-17,y+30,a[4]);
  }
  if(!raised) {
    if(!q.hidden && !disarmed) weapon(s,gear,q.hand,q.angle,q.depth);
    arm(s,[sx,sy],q.hand,f,false,kind);
  }
  if (kind!=='stalker') shoulderPlate(s,sx,sy,f,kind);
  else {
    s.line(sx-4,sy-4,sx+3,sy-3,m[2],4);
    s.line(sx-4,sy-5,sx+2,sy-5,a[4]);
  }
  if (kind==='boss') {
    const g=pen(s,sx,sy);
    g.poly('74433d',-10,-5,2,-10,7,-4,2,-5,-3,-2,-12,1,-9,-2,-15,-1);
    g.path('f6d69a',-13,-2,-6,-6,-6,-4,0,-9,5,-7);
    g.path('d79658',-12,0,-8,-2,-10,1,-4,-3,-3,-2,0,-6);
    g.path('ffd994',-11,5,-8,13,-6,9,-3,14,1,10);
  }
  if (hero) s.dot(sx+3,sy-5,'fff9ce');
  if (spinning) {
    const sprite = body.trim();
    const ground = action==='flip' ? 0 : sprite.oy-sprite.h;
    const [cx,cy] = s.point(x-4,y);
    const layer = new Surface(240,210,120,155);
    const collarY = Math.min(-13,cy+ground);
    mantle(layer,q,cx,collarY,f.cloth,kind);
    scarf(layer,q,cx-2,collarY);
    layer.draw(sprite,0,ground);
    return layer.outline(ink).trim();
  }
  const image = body.outline(ink).trim();
  if (action==='fallDeath') image.oy=image.h-1;
  // Bake the actual tip, relative to the feet, alongside contact frames.
  // Both the hit and the painted trail will use this pose on slow displays.
  if (!disarmed && (action.startsWith('swing') || action === 'strike')) {
    const tip = {greatsword:[54,0], daggers:[28,0], hammer:[54,0], cleaver:[30,-8],
      axe:[51,2], maul:[66,0], ghost:[33,0]}[gear];
    image.tip = pen(s, ...q.hand, q.angle).point(...tip).map(Math.round);
  }
  return image;
}

module.exports=actor;
