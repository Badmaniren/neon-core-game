const { pen } = require('./raster.cjs');
const { atan2, hypot, max, sqrt } = Math;
const ink = '100e1b';
const steel = ['19182c','30314b','4e5875','8596b0','b9ced3','fff1cd'];
const bronze = ['281624','542630','8c4740','c07848','efaf61','ffe39b'];
const bone = ['241b2c','4f3541','805450','b68a68','e9c995','fff3cc'];
const coal = ['130f21','2a1d31','483044','714250','a75c4b','eb965a'];
const blue = ['141128','252241','344664','45858c','68cdc1','daffe1'];
const red = ['230f21','4a1628','801b32','bb2b38','ed5240','ff9962'];
const ivory = ['1a1928','383245','63576a','9d8b8a','d8bd96','ffe5ae'];
const families = {
  guard: { plate:steel, accent:bronze, cloth:red, scale:1 },
  stalker: { plate:bone, accent:bronze, cloth:coal, scale:.87 },
  warden: { plate:coal, accent:bronze, cloth:['1d1120','341529','651c31','902439','bd4040','e8714d'], scale:1 },
  wraith: { plate:blue, accent:blue, cloth:blue, scale:.94 },
  boss: { plate:bronze, accent:ivory, cloth:red, scale:1.29 }
};

function joint(a,b,upper,lower,side) {
  const x=b[0]-a[0], y=b[1]-a[1], len=max(0.01, hypot(x,y));
  const distance = (len*len + upper*upper - lower*lower)/(2*len);
  const bend = sqrt(max(0, upper*upper-distance*distance))*side;
  return [a[0]+(x*distance+y*bend)/len, a[1]+(y*distance-x*bend)/len];
}

function segment(s, a, b, width, metal, trim, shade, distal) {
  const angle=atan2(b[1]-a[1],b[0]-a[0]);
  const g=pen(s, ...a, angle);
  const l=hypot(b[0]-a[0],b[1]-a[1]);
  const r=width/2;
  const hi=shade ? 2 : 4, mid=shade ? 1 : 2;
  g.line(ink,0,0,l,0,width);
  g.poly(metal[mid],0,-r+1, l*.48,-r, l,-r*.42, l,r*.53, 1,r-1);
  if (distal) {
    g.poly(metal[hi-1],1,-r, l*.53,-r+.3, l-2,-r*.38, l*.4,0, 0,-.7);
    g.path(metal[hi],0,-r+1, l*.55,-r+1,l*.75,-r+2);
    g.line(trim[hi],l-3,-r*.6,l-2,r*.55);
    g.line(ink,l-1,-r*.55,l,r*.65);
  } else {
    g.line(metal[hi-1],2,-r+.7,l*.67,-r+1.7);
    g.line(ink,l*.5,-r+1.2,l*.53,r-1);
  }
}

function boot(s, ankle, m, shade, angle = 0) {
  const [x,y]=ankle, hi=shade ? 2 : 4;
  const g=pen(s,x,y,angle);
  g.poly(ink,-4,-6,3,-6,4,-4,9,-2,10,1,-4,1);
  g.poly(m[hi-1],-3,-5,2,-5,4,-3,8,-2,8,-1,-3,-1);
  g.line(m[hi],3,-3,7,-2);
  g.line(ink,1,-4,2,-2);
}

function leg(s, hip, foot, f, far, kind) {
  const ankle=[foot[0],foot[1]-3];
  const knee=joint(hip,ankle,14,14,1);
  const {plate,accent}=f;
  const heavy=kind==='warden'||kind==='boss', lean=kind==='stalker';
  const size=heavy?11:lean?6:8;
  // In a deep crouch the rear knee is a third support. A two-link
  // solution alone would let the knee pad sink through the floor.
  if (foot[1] >= -2) knee[1]=Math.min(-Math.ceil(size/2)-1,knee[1]);
  segment(s,hip,knee,size+1,plate,accent,true,false);
  segment(s,knee,ankle,size,plate,accent,far,true);
  boot(s,foot,plate,far);
  const k=pen(s,...knee);
  k.poly(ink,-4,-3,3,-5,6,-1,4,4,0,5,-4,2);
  k.poly(plate[far?1:2],-3,-2,2,-4,5,-1,3,3,0,4,-3,1);
  k.path(plate[far?2:4],-2,-2,2,-3,4,-1,2,2);
  if (!far) k.dot(accent[4],-2,0);
}

function arm(s,shoulder,hand,f,far,kind) {
  const {plate,accent}=f;
  const elbow=joint(shoulder,hand,13,14,-1);
  const width=kind==='stalker'?5:kind==='boss'||kind==='warden'?10:7;
  segment(s,shoulder,elbow,width,plate,accent,far,false);
  segment(s,elbow,hand,width+1,plate,accent,far,true);
  s.oval(...elbow,3,3,plate[far?0:1]);
  s.oval(...hand,4,4,ink);
  s.oval(...hand,3,3,plate[far?1:2]);
  s.line(hand[0]-2,hand[1]-2,hand[0]+1,hand[1]-2,plate[far?2:4]);
  s.line(hand[0],hand[1],hand[0]+2,hand[1]-1,plate[far?0:3]);
  s.dot(hand[0]+2,hand[1],accent[3]);
}

function shoulderPlate(s,x,y,f,kind,angle = 0) {
  const {plate:m,accent:a}=f;
  const heavy=kind==='warden'||kind==='boss';
  const g=pen(s,x,y,angle,heavy?1.24:1);
  if (heavy) {
    g.poly(a[2], -9,0,-14,-12,-4,-4,-4,-14,3,-5,3,0);
    g.path(a[4],-13,-11,-5,-4,-4,-13,2,-4);
  }
  g.poly(ink,-9,2,-6,-5,-1,-8,5,-6,8,1,6,6,0,9,-9,7);
  g.poly(m[2],-8,1,-5,-4,0,-7,5,-5,7,1,5,5,-1,7,-8,6);
  g.poly(m[3],-6,-1,-2,-5,3,-5,6,0,2,2,-5,2);
  g.poly(m[4],-3,-4,0,-6,4,-4,5,0,1,-2,-5,0);
  g.line(m[5],0,-6,3,-5);
  g.path(ink,-8,3,0,4,6,1);
  g.path(a[3],-8,4,0,5,6,2);
  g.path(a[5],0,5,4,3);
  g.dot(a[5],-5,1);
  if (kind==='boss') {
    g.path(a[5],-6,-3, 1,1, 4,-3);
    g.line(a[4],0,-6,0,2);
  }
}

function torso(s,q,f,kind) {
  const {plate:m,accent:a,cloth:c}=f;
  const g=pen(s,q.x,q.y,q.rotation ?? atan2(q.lean,18),kind==='warden'||kind==='boss'?1.14:1);
  g.poly(ink,-9,-19,5,-22,12,-16,8,-2,9,6,-8,6,-11,-9);
  g.poly(m[1],-8,-17,4,-20,10,-16,6,-2,-7,2);
  if(kind==='stalker') {
    g.line(m[3],1,-17,2,0,3);
    for(let i=0;i<4;i++){
      g.path(m[3],-6,-15+i*3,3,-12+i*3,8,-15+i*3);
      g.line(m[4],3,-12+i*3,7,-14+i*3);
    }
  } else {
    g.poly(m[2],-6,-19,5,-20,11,-16,9,-10,4,-7,-6,-11);
    g.poly(m[3],-4,-18,7,-19,11,-16,7,-11,3,-10,-3,-13);
    g.poly(m[4],2,-17,8,-18,11,-16,7,-15,4,-12);
    g.path(a[4],-5,-12,4,-8,10,-12);
    g.line(m[5],7,-18,10,-16);
    for (let i=0;i<2;i++){
      g.path(m[3],-6,-8+i*3,4,-5+i*3,8,-7+i*3);
      g.line(ink,4,-4+i*3,8,-6+i*3);
    }
    g.line(a[2],-6,-16,4,-1,3);
    g.line(a[4],-5,-16,5,-1);
    g.line(ink,-7,-13,2,-1);
  }
  if (!q.tucked) {
    g.poly(c[1],-7,0,4,2,4,15,1,12,-2,17,-6,9);
    g.poly(c[3],0,1,7,1,9,12,6,10,5,15,2,12);
    g.line(a[3],5,3,7,10);
  }
  g.poly(m[2],-9,0,-2,1,-4,9,-8,8,-12,9);
  g.line(m[4],-9,4,-4,5);
  g.poly(ink,-10,-3,7,-1,8,3,-9,2);
  g.line(a[2],-8,-1,7,1,2);
  g.poly(a[4],2,-2,7,-2,7,3,2,3);
  g.line(a[1],4,0,5,0);
  g.line(a[5],3,-2,6,-2);
  g.dot(a[4],-5,0);
}

module.exports={ink,steel,bronze,bone,coal,blue,red,ivory,families,leg,arm,shoulderPlate,torso,
  segment,boot};
