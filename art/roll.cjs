// A shoulder roll in ground coordinates. The travelling origin is the
// collision body's centre projected onto the floor. Only the torso turns.
// One authored pose every two physics ticks, with explicit contact points.
// hip, spine angle, helmet, pitch, near knee/foot, far knee/foot, palms.
const { Surface, pen } = require('./raster.cjs');
const { ink, red, families, segment, boot, shoulderPlate, torso, arm } = require('./armor.cjs');
const head = require('./heads.cjs');
const weapon = require('./arms.cjs');
const guard = families.guard;
const frames = [
  [-3,-23, .25,  9,-50,.18,   12,-16,15,-1,0,   -3,-11,-13,-1,0,   16,-25,20,-30],
  [-4,-18, .55, 15,-42,.55,   10,-17,13,-1,0,   -5,-10,-15,-1,0,   18,-20,24,-21],
  [-5,-16, .95, 20,-31,1.06,   9,-16,8,-1,0,   -10,-8,-20,-1,0,    24,-8,30,-14],
  // Plant the near palm at world x = 40 for the takeoff.
  [-6,-20,1.40, 21,-23,1.7,    6,-9,-2,-1,0,   -19,-16,-30,-6,.4,  23,-4,30,-7],
  [-5,-27,2.07, 20,-17,2.47,   6,-16,-5,-9,.8, -17,-21,-28,-10,1,  12,-4,22,-4],
  [-1,-32,2.52, 19,-19,3.45,   7,-21,-7,-14,1, -13,-23,-27,-24,1.5, 0,-4,10,-4],
  // Chin tucked, weight on the shoulder. The trailing boot passes above.
  [ 0,-29,2.89, 16,-17,3.9,    8,-38,-3,-28,2, -10,-38,-24,-34,2,   0,-4,10,-8],
  [ 0,-26,3.45,  5,-18,4.15,  13,-34,2,-44,2.6,-3,-39,-17,-46,2.7, 14,-19,-13,-6],
  [ 2,-22,4.15, -9,-23,5.05,  13,-32,9,-47,3.3, 2,-35,-6,-45,3.2,  10,-28,-11,-5],
  [ 2,-14,4.72,-14,-25,5.65,  10,-27,21,-37,4, -5,-26,5,-40,3.8,    7,-26,-18,-4],
  [-1,-10,5.10,-16,-28,5.92,   8,-23,22,-24,5, -5,-24,8,-33,4.5,    5,-24,-23,-4],
  // Reach for the ground with the heel. The other knee folds under.
  [-5, -9,5.67, -9,-33,6.45,   4,-22,20,-14,5.7,-5,-24,10,-22,5,    8,-14,-25,-4],
  [-6,-11,6.26,  2,-38,6.85,   5,-19,22,-4,6, -11,-19,4,-15,5.5,   13,-15,-21,-6],
  [-4,-14,6.74, 12,-38,6.86,   6,-22,21,-1,6.28,0,-6,-12,-4,6,      0,-5,26,-16],
  [-3,-16,7.05, 18,-31,6.89,  11,-18,18,-1,6.28,-4,-5,-20,-2,6.1,   9,-4,26,-14]
];
const stop = [
  frames.at(-1),
  [-5,-14,7.04,16,-29,6.97, 9,-17,19,-1,6.28, -6,-5,-22,-2,6.1,   2,-4,25,-13],
  [-6,-14,6.93,14,-30,6.85, 8,-17,19,-1,6.28, -7,-5,-23,-2,6.1,  -6,-4,24,-16],
  [-5,-15,6.79,12,-34,6.77, 8,-18,17,-1,6.28, -7,-6,-22,-2,6.1,  -9,-6,23,-21],
  [-4,-17,6.69,10,-38,6.65, 9,-19,15,-1,6.28, -6,-7,-21,-2,6.1,  -4,-10,22,-22],
  [-3,-19,6.64,10,-42,6.58,10,-19,13,-1,6.28, -6,-8,-20,-2,6.1,   4,-15,20,-24],
  [-2,-22,6.55, 9,-47,6.49,11,-18,12,-1,6.28, -5,-9,-18,-2,6.1,   8,-20,18,-26],
  [-1,-24,6.46, 8,-51,6.38,11,-17,11,-1,6.28, -3,-11,-15,-1,6.28,11,-24,16,-28],
  [ 0,-26,6.39, 5,-55,6.28,10,-16,10,-1,6.28, -2,-13,-11,-1,6.28,12,-27,15,-30]
];
const resume = [
  frames.at(-1),
  [-4,-16,7.04,16,-30,6.96, 10,-17,14,-1,6.28, -6,-6,-20,-4,6.2,    3,-5,26,-20],
  [-3,-17,6.98,16,-33,6.85, 10,-17,9,-1,6.28,  -9,-9,-23,-7,6,     -3,-11,28,-23],
  [-2,-19,6.88,15,-37,6.68, 10,-16,5,-1,6.28, -10,-11,-24,-12,6,   -8,-17,25,-27],
  [-1,-22,6.78,13,-43,6.55, 10,-14,1,-1,6.28,  -8,-11,-21,-15,6,  -12,-21,22,-31],
  [ 0,-24,6.66,11,-48,6.42, 10,-13,-2,-1,6.28, -4,-10,-18,-16,6,  -13,-26,20,-37]
];

function drawLeg(s, x,y, knee,foot,angle,far) {
  const {plate,accent} = guard;
  segment(s,[x,y],knee,9,plate,accent,true,false);
  segment(s,knee,foot,8,plate,accent,far,true);
  const k = pen(s,...knee,angle);
  k.poly(ink,-4,-3,3,-5,6,-1,4,4,0,5,-4,2);
  k.poly(plate[far?1:2],-3,-2,2,-4,5,-1,3,3,0,4,-3,1);
  k.path(plate[far?2:4],-2,-2,2,-3,4,-1,2,2);
  boot(s,foot,plate,far,angle);
}

function roll(action, t, gear, mantle, scarf) {
  const poses = action==='roll' ? frames : action==='plant' ? stop : resume;
  const index = Math.round(t*(poses.length-1));
  const [x,y,rotation,hx,hy,pitch,kx,ky,fx,fy,a,bx,by,rx,ry,b,ax,ay,dx,dy]=poses[index];
  const s=new Surface(240,210,120,155);
  const root=pen(s,x,y,rotation);
  const near=root.point(-4,-16);
  const far=root.point(3,-16);
  const neck=root.point(0,-17);
  const rising=action!=='roll', running=action==='strideOut';
  const wave=Math.sin(t*4);
  const q={ x,y,rotation,tucked:!rising || t<.7,
    wind:running ? .94 : rising ? .94-.82*t : .53+.4*Math.sin(t*2.1), wave,phase: t*5 };
  const clothY = Math.min(-14,neck[1]);
  mantle(s,q,neck[0]-3,clothY,guard.cloth,'guard');
  scarf(s,q,neck[0]-6,clothY);
  drawLeg(s,x,y,[bx,by],[rx,ry],b,true);
  arm(s,far,[dx,dy],guard,true,'guard');
  torso(s,q,guard,'guard');
  drawLeg(s,x,y,[kx,ky],[fx,fy],a,false);
  s.line(...neck,hx,hy,ink,9);
  head(s,'guard',hx,hy,pitch);
  const collar = pen(s,...neck,rotation);
  collar.poly(red[1],-10,-4,0,-2,10,-4,8,3,1,6,-9,1);
  collar.path(red[4],-9,-4,0,-2,9,-4);
  collar.path(red[3],-8,-2,2,2,8,-2);
  // Both hands are free during the roll. Bring the weapon back above
  // the floor once the planted palm leaves the ground.
  if (rising && t>=.60) {
    const angle = running ? 3.3 - t*.45 : .38 - (1-t)*.78;
    weapon(s,gear,[ax,ay],angle);
    if (gear==='daggers') weapon(s,gear,[dx,dy],-.85);
  }
  arm(s,near,[ax,ay],guard,false,'guard');
  shoulderPlate(s,...near,guard,'guard',rotation);
  s.dot(...root.point(-2,-20),'fff9ce');
  // Keep the sole, gauntlet or shoulder on the ground under the moving
  // centre. No rotation of a completed figure takes place at runtime.
  const image=s.outline(ink).trim();
  image.oy=image.h-1;
  return image;
}
module.exports=roll;
