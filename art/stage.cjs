const weapon = require('./arms.cjs');
const { Surface, pen } = require('./raster.cjs');
const { int, random, tone } = require('./sky.cjs');
const { ink, bronze:a, steel, red, families, leg, shoulderPlate } = require('./armor.cjs');
const head = require('./heads.cjs');
const { max, min, round, sin, cos, abs, PI } = Math;
const rock=['0d0c1b','19172a','282338','40354e','64536a','977876','daa078','ffdc99'];
const atlas=new Surface(1024,1184);
const rects={};
let left=1,top=1,bottom=1;
function tile(name,image) {
  if (left+image.w>=atlas.w) {
    top=bottom+2;
    left=1;
  }
  if(top+image.h>atlas.h) throw new Error('Stage atlas full');
  rects[name]=[left,top,image.w,image.h];
  atlas.draw(image,left,top);
  left+=image.w+2;
  bottom=max(bottom,top+image.h);
}

function bricks(s,y0,y1,h,width,depth=0) {
  s.box(0,y0,s.w,y1-y0,rock[0]);
  for(let y=y0;y<y1;y+=h) {
    const row=(y-y0)/h;
    for(let x=-width*(row%2)/2;x<s.w;x+=width) {
      const level=max(1,3-depth-(row>=2?1:0));
      const col=tone(rock[level],rock[level-1],random()*.59);
      const next=tone(rock[level],rock[level+1],.44);
      const cut=int(0,3);
      s.box(x+1,y+1,width-2,h-2,col);
      s.box(x+1+cut,y+1,width-3-cut,1,next);
      s.box(x+width-3,y+2,1,h-4,rock[level-1]);
      for(let k=0;k<width*.26;k++){
        const tx=x+int(1,width-5),ty=y+int(2,h-2);
        s.box(tx,ty,int(1,4),1,random()<.5?rock[level-1]:next);
      }
      if(random()<.47) {
        const crack=x+int(3,width-5);
        s.path(rock[0],crack,y,crack-3,y+round(h*.46),crack-1,y+round(h*.48),crack-4,y+h-2);
      }
    }
  }
}
function rim(s,w,platform) {
  s.box(0,0,w,10,rock[0]);
  for(let x=0;x<w;){
    const l=min(w-x,int(19,47));
    const m=platform?steel:rock;
    s.box(x,0,l-1,6,m[3]);
    s.box(x+1,0,l-3,1,platform?'ddd9c4':rock[7]);
    s.box(x,1,l-2,1,platform?m[4]:rock[5]);
    s.box(x+1,4,l-3,3,m[2]);
    s.box(x+2,6,l-3,1,m[1]);
    s.box(x+1,7,l,1,rock[4]);
    for(let i=0;i<5;i++)s.box(x+int(0,l-2),int(2,5),int(1,4),1,m[int(2,4)]);
    s.line(x+l-2,1,x+l-4,4,m[1]);
    x+=l;
  }
}
function seal(s,x,y,r,bright=false) {
  const g=pen(s,x,y);
  g.poly(ink,0,-r*1.3,r,0,0,r*1.3,-r,0);
  g.path(a[bright?5:3],0,-r,r*.75,0,0,r,-r*.75,0,0,-r);
  g.line(bright?'ffe99c':a[4],0,-r*.5,0,r*.5);
  g.dot(bright?'ffffff':a[5],0,0);
}

function floorTile() {
  const s=new Surface(768,96);
  bricks(s,10,96,16,48,1);
  rim(s,s.w,false);
  s.box(0,26,s.w,1,rock[3]);
  for(let x=12;x<s.w;x+=96) {
    s.box(x-10,10,20,11,rock[0]);
    s.box(x-9,11,18,9,rock[2]);
    s.box(x-6,17,12,9,rock[1]);
    s.path(rock[3],x-8,11,x-4,17,x,23,x+5,14,x+8,11);
    seal(s,x,15,4);
  }
  for(let x=0;x<s.w;x+=int(3,22)){
    const y=int(13,64);
    s.box(x,y,int(1,3),1,'553041');
    if(random()<.16) s.dot(x+1,y,a[3]);
  }
  tile('floor',s);
}
function platform(w) {
  const s=new Surface(w,38);
  s.box(2,4,w-4,15,rock[0]);
  s.box(6,10,w-12,6,rock[2]);
  s.box(8,11,w-16,1,rock[3]);
  for(let x=9;x<w-8;x+=12) {
    s.path(rock[4],x,12,x+3,15,x+6,12);
    s.line(x+4,11,x+9,15,ink);
  }
  s.box(6,17,w-12,2,rock[3]);
  s.box(7,18,w-14,1,rock[1]);
  for(const x of [13,w-14]) {
    const g=pen(s,x,10);
    g.poly(ink,-11,0,11,0,9,11,4,15,0,24,-4,15,-9,11);
    g.poly(rock[2],-10,0,10,0,8,9,3,14,0,20,-3,14,-8,9);
    g.path(a[3],-8,-4,-8,5,0,13,8,5,8,-4);
    g.line(a[4],0,13,0,17);
    seal(s,x,13,6,true);
    for(let q=-1;q<=1;q+=2)s.line(x+q*7,21,x+q*5,26,a[1]);
  }
  rim(s,w,true);
  for(let x=36;x<w-35;x+=int(8,24)){
    const z=int(19,30);
    s.poly(rock[1],x-1,18,x+5,18,x+2,z-4,x,z);
    s.line(x,19,x,z-2,rock[2]);
  }
  tile('ledge'+w,s);
}

function column() {
  const s=new Surface(48,150);
  bricks(s,0,150,15,25,1);
  for (let x=0;x<48;x+=8) {
    s.box(x,18,1,119,rock[3]);
    s.box(x+2,18,1,119,rock[1]);
  }
  s.box(12,15,24,110,ink);
  s.poly(rock[2],13,23,34,23,34,111,24,125,13,111);
  s.poly(rock[1],15,27,32,27,32,109,24,118,15,109);
  s.poly('651d2c',16,25,31,25,31,97,27,91,25,109,16,100);
  s.box(17,25,2,72,'a04437');s.box(28,25,1,67,'972b34');
  s.box(22,27,3,75,'4b182d');
  seal(s,24,53,9);
  s.line(24,61,24,82,a[3]);
  for(let y of [10,128,139]){
    s.box(0,y,48,11,ink);
    s.box(1,y+1,46,7,rock[3]);s.box(3,y+2,42,5,rock[2]);
    for(let x=4;x<48;x+=7)s.box(x,y+3,3,3,rock[1]);
    s.box(2,y+8,43,1,rock[4]);
  }
  for(let x of [1,44]) {
    s.line(x,15,x,125,rock[4],2);
    s.line(x+2,17,x+2,126,rock[2]);
    for(let y=29;y<132;y+=19)s.line(x-1,y,x+2,y,rock[0]);
  }
  rim(s,s.w,false);
  s.box(0,8,48,1,a[4]);
  tile('column',s);
}

function barrel() {
  const s=new Surface(26,32);
  s.poly(ink,3,0,23,0,26,10,26,24,23,32,3,32,0,23,0,10);
  for(let x=1;x<=21;x+=4){
    const off=round((x-11)*.25);
    const base=x<=13?2:1;
    s.poly(a[base],x-off,2,x+3-off,2,x+3,17,x+3-off,30,x-off,30,x,17);
    s.path(a[base+1],x-off,3,x,14,x-off,29);
  }
  for(let y of [4,22]){
    s.box(1,y,24,5,ink);
    s.box(1,y,23,3,steel[2]);
    s.box(2,y,16,1,steel[4]);
    for(let x of [4,10,20]) s.dot(x,y+1,steel[5]);
  }
  s.box(4,0,17,1,'fcad66');
  seal(s,12,15,5);
  tile('barrel',s);
}

function gateway() {
  const s=new Surface(136,158);
  const g=pen(s,68,158);
  for (const [w,h,c] of [[52,142,ink],[49,139,rock[3]],[46,135,rock[1]],[43,131,rock[4]],
    [41,129,rock[2]],[36,122,rock[0]],[34,120,a[3]],[32,117,ink]]) {
    g.poly(c,-w,0,-w,-78,-w*.81,-h+27,0,-h,w*.81,-h+27,w,-78,w,0);
  }
  for(const dir of [-1,1]){
    const x=68+dir*47;
    s.box(x-7,47,15,111,ink);
    s.box(x-6,48,13,105,rock[2]);
    for(let j=-5;j<=5;j+=4)s.line(x+j,51,x+j,152,rock[4]);
    for(const y of [43,59,130,143,151]) {
      s.box(x-12,y,24,8,ink);s.box(x-11,y+1,22,5,rock[3]);s.box(x-10,y+1,21,1,rock[5]);
    }
    s.poly(ink,x-9,43,x,5,x+9,43);
    s.path(a[4],x-6,43,x,10,x+6,43);
    seal(s,x,28,4);
    for(let j=0;j<4;j++){
      const dx=dir*(j*7+13);
      g.line(rock[0],dx,-130+j*6,dx+5*dir,-140+j*6,2);
      g.line(a[3],dx,-128+j*6,dx+5*dir,-138+j*6);
    }
  }
  seal(s,68,26,13,true);
  s.line(68,0,68,15,a[4]);
  for(let i=-2;i<3;i++){
    const x=68+i*11;
    s.box(x-2,52+abs(i)*10,4,106-abs(i)*10,rock[1]);
    s.line(x-1,52+abs(i)*10,x-1,156,rock[2]);
  }
  tile('portal',s);
}

function shrine(){
  const s=new Surface(108,74);
  for(let i=0;i<3;i++){
    const y=68-i*6,x=8+i*10;
    s.box(x,y,108-2*x,6,ink);
    s.box(x+1,y+1,106-2*x,3,rock[3]);
    s.box(x+3,y+1,102-2*x,1,rock[5]);
  }
  s.box(34,30,40,27,ink);
  s.box(37,31,34,24,rock[2]);
  for(let i=39;i<73;i+=5)s.line(i,33,i,53,rock[4],2);
  for(const d of [-1,1]){
    const g=pen(s,54,30);
    for(let i=0;i<4;i++) {
      const x=(21+i*5)*d;
      g.poly(rock[3], d*13,13,x,-27+i*7,x+d*2,-14+i*6,d*15,17);
      g.path(rock[5],d*13,9,x,-27+i*7,x+d*1,-20+i*7);
      g.line(a[3],x+d*2,-14+i*6,d*15,16);
    }
  }
  s.box(29,25,50,6,ink);s.box(31,26,46,2,a[4]);s.box(32,30,44,1,a[2]);
  seal(s,54,42,11);
  tile('shrine',s);
}
function rail(){
  const s=new Surface(480,80);
  for(let x=0;x<480;x+=10){
    const height=int(18,37);
    s.box(x,80-height,2,height,rock[0]);
    s.poly(rock[1],x-2,84-height,x+1,73-height,x+4,84-height);
    s.line(x+1,75-height,x+1,81-height,rock[3]);
  }
  s.box(0,62,480,3,rock[0]);
  s.box(0,62,480,1,rock[3]);
  for(let x=36;x<480;x+=120){
    s.box(x-6,36,12,47,rock[0]);
    s.box(x-9,36,18,6,rock[1]);
    s.box(x-8,35,17,1,rock[4]);
    s.poly(rock[1],x-6,35,x,17,x+6,35);
    s.line(x,18,x+6,35,rock[3]);
    s.box(x-5,46,2,35,rock[3]);
  }
  for(let i=0;i<240;i++) {
    const x=int(0,478);
    s.poly(rock[0],x-3,80,x+int(-8,8),int(62,78),x+3,80);
  }
  tile('rail',s);
}
function arch() {
  const s=new Surface(640,498);
  for(const side of [-1,1]) {
    const left=side===1?0:639;
    const g=pen(s,left,0);
    let last=400;
    for(let dx=0;dx<=320;dx++){
      const v=1-dx/320;
      const high=round(55+260*(1-Math.sqrt(1-v**1.28)));
      const x=left+dx*side;
      if(dx<15){
        s.box(x,0,1,498,'141020');
        continue;
      }
      s.box(x,0,1,high,'171327');
      s.box(x,high-16,1,10,'251934');
      s.box(x,high-14,1,2,'41233b');
      s.box(x,high-2,1,2,'52243a');
      s.box(x,high,1,1,'88404a');
      if(dx>15 && dx%16===0) s.line(x,high-2,x-side*4,high-19,'110f23',2);
      if(dx>15&&Math.abs(last-high)>1)s.line(x-side,last,x,high,'712e42');
      last=high;
      if(dx>27 && dx%48===0){
        s.box(x-2,high-2,4,9,'211526');
        s.line(x,high-2,x,high+int(11,25),rock[2]);
        s.dot(x,high+17,a[3]);
      }
    }
    for(let k=0;k<4;k++){
      const x=left+side*(2+6*k);
      s.box(x-4,144,8,353,rock[0]);
      s.box(x-2,144,4,353,rock[1]);
      s.box(x+side*2,146,1,350,rock[2]);
    }
    for(let y of [126,141,163,171,365,384,425,454,469]){
      const w=y<150||y>425?35:26;
      const x=side>0?0:640-w;
      s.box(x,y,w,12,rock[0]);s.box(x,y+2,w,6,rock[2]);s.box(x,y+2,w,1,rock[3]);
      s.box(x,y+4,w,3,rock[1]);s.box(x,y+8,w,1,'472839');
    }
    for(let y=200;y<357;y+=32)s.box(left+side*16,y,4,4,rock[3]);
    // Long torn standards flank the arch.
    for(let x=0;x<11;x++){
      const c=['2c1021','47152a','611d2c','441527','340f24'];
      const xx=left+x*side;
      const h=int(116,134)-x*2;
      s.box(xx,184,1,h,c[round(x/3)]);
      if(x===8)s.box(xx,184,1,h,'913333');
      if(x<6)s.box(xx,214+x*2,1,2,'ae643d');
      if(x<6)s.box(xx,237-x*2,1,2,'ae643d');
    }
    for (let i=0;i<4;i++) {
      const x=45+i*8;
      g.poly('2c1931',side*23,141,side*20,195,side*x,130-i*7,side*x,120-i*7);
      g.line('653043',side*23,186,side*x,130-i*7);
    }
  }
  // A vaulted ceiling comes into view above the highest walkways.
  for (let y=3;y<55;y+=22){
    s.box(0,y,640,14,'100e20');
    s.box(0,y+1,640,3,'251c32');
    s.box(0,y+12,640,1,'49263a');
    for(let x=0;x<640;x+=16) s.box(x+3,y+4,8,6,'1b1527');
  }
  for(let i=-4;i<=4;i++) {
    const x=320+i*7;
    s.line(x,7,x,51+abs(i)*4,'110c1b',4);
    s.line(x-2,9,x-2,56+abs(i)*4,'412139');
  }
  seal(s,320,37,22);
  tile('arch',s);
}

function edge() {
  const s=new Surface(128,498);
  bricks(s,0,498,22,43,2);
  // Reuse the same courses of stone behind the mobile controls without
  // advancing the random sequence that paints the throne.
  const wall=new Surface(256,s.h);
  wall.draw(s,0,0);
  for(let j=0;j<4;j++) {
    const x=64+j*12;
    s.box(x,0,11,498,rock[1]);
    s.box(x+1,0,3,498,rock[2]);
    s.box(x+3,0,1,498,rock[3]);
    s.box(x+10,0,1,498,rock[0]);
  }
  for(const y of [48,87,168,179,204,373,409,455,469]){
    s.box(45,y,83,15,rock[0]);
    s.box(47,y+2,80,8,rock[2]);
    s.box(48,y+2,79,2,rock[3]);
    for(let i=51;i<128;i+=7)s.box(i,y+5,3,4,rock[1]);
    s.box(46,y+12,77,1,rock[3]);
  }
  s.box(107,0,20,498,rock[1]);
  for(let y=-10;y<498;y+=25) {
    s.box(108,y,20,24,rock[2]);
    s.box(111,y+2,14,21,rock[1]);
    s.box(126,y+2,2,21,rock[4]);
    s.box(114,y+5,int(3,11),1,rock[2]);
  }
  s.box(33,28,47,286,'301124');
  s.poly('301124',33,300,80,300,59,379);
  for(let i=0;i<17;i++){
    const x=34+i*2.5;
    s.box(x,28,3,round(292-abs(x-55)*1.55),['491429','5b1929','461124'][int(0,2)]);
  }
  for(let x of [37,75])s.box(x,34,1,271,a[2]);
  seal(s,56,234,20);
  s.line(56,254,56,301,a[3]);s.line(56,214,56,159,a[3]);
  for(let i=0;i<20;i++)s.line(31+i*2,26,32+i*2,int(31,41),rock[2]);
  for (const x of [37,49,61]) {
    wall.box(x,0,12,s.h,rock[0]);
    wall.box(x+1,0,9,s.h,rock[1]);
    wall.box(x+2,0,2,s.h,rock[2]);
  }
  wall.draw(s,128,0);
  tile('edge',wall);
}
function brazier() {
  const s=new Surface(56,64);
  for (const side of [-1,1]) {
    const g=pen(s,28,0);
    const d=side;
    g.poly(ink,0,28,d*26,22,d*21,32,d*11,43,0,51);
    g.poly(a[2],0,30,d*23,25,d*14,38,0,44);
    g.path(a[4],0,42,d*12,36,d*23,25);
    g.line(a[3],d*7,27,d*17,10,2);
    g.line(a[4],d*12,23,d*18,10);
    g.line(ink,d*13,10,d*22,10,3);
    g.line(a[5],d*13,8,d*22,8);
    g.line(ink,d*5,30,d*13,38,2);
    g.line(a[1],d*19,26,d*23,19,3);
  }
  s.box(6,24,44,5,ink);s.box(7,25,42,2,a[4]);
  s.line(28,21,28,58,ink,4);s.line(28,10,28,59,a[3]);
  seal(s,28,34,9,true);
  seal(s,28,55,5);
  tile('brazier',s);
}

function lampPost() {
  const s=new Surface(36,156);
  s.box(13,9,10,147,'191223');
  s.box(15,11,2,145,'482432');
  s.box(19,11,2,145,'301a2b');
  for(const d of [-1,1]) {
    const g=pen(s,18,7);
    g.poly(rock[0],0,22,d*14,0,d*15,-6,0,-3);
    g.poly(a[1],0,11,d*13,0,d*13,-3,0,0);
    g.path(a[3],0,12,d*8,5,d*14,-3);
    g.path('291524',0,29,d*10,23,d*14,12,d*9,6);
    g.line('763237', d*4,23,d*9,18);
    g.poly('181121',d*4,88,d*9,93,d*11,141,0,146);
    g.line('392034',d*6,97,d*7,136);
  }
  for (const y of [5,33,95,134,144]) {
    const w=y===5 || y>100?30:14, x=18-w/2;
    s.box(x,y-2,w,5,rock[0]);
    s.box(x+1,y-1,w-2,1,y===5?a[5]:'72303b');
    s.box(x+1,y,w-2,1,y===5?a[3]:'392036');
  }
  seal(s,18,17,7);
  tile('post',s);
}

// Loose armour has its own silhouette. Cutting rectangles out of a
// standing pose used to leave pieces of the background arm and weapon.
function fragments(kind) {
  const f = families[kind];
  for (const part of ['helm','plate','greave']) {
    const s = new Surface(88,88,44,44);
    if (part === 'helm') {
      head(s,kind,0,0,.21);
    } else if (part === 'plate') {
      const m=f.cloth;
      s.poly(m[1],-22,11,-17,2,-13,-11,11,-6,13,8,6,13,1,9,-8,15,-7,9);
      s.poly(m[2],-20,9,-10,-7,9,-5,1,8,-6,12,-1,2,-9,6,-7,1);
      s.path(m[3],-16,5,-9,-2,4,5,10,-5);
      shoulderPlate(s,2,-2,f,kind);
      s.line(-10,-8,10,-8,f.accent[3]);
    } else if (kind==='wraith') {
      for(let i=0;i<4;i++) {
        const x=-11+i*6, y=i%2?2:-6;
        s.poly(f.plate[1],x,y-3,x+6,y+1,x+5,y+9,x-3,y+5);
        s.path(f.plate[3],x+1,y,x+6,y+1,x+2,y+5);
        s.dot(x+1,y,f.plate[5]);
      }
    } else leg(s,[-9,-6],[6,8],f,false,kind);
    tile(kind+part,s.outline(ink).trim());
  }
}

floorTile();
for(const width of [160,176,192,256])platform(width);
column();
barrel();
gateway();
shrine();
rail();
for (const kind of ['stalker','warden','wraith','boss']) fragments(kind);
arch();
edge();
brazier();
lampPost();
for (const kind of ['axe', 'cleaver']) {
  const s = new Surface(76,42);
  weapon(s,kind,[kind === 'axe' ? 19 : 28,16],0);
  tile(kind,s);
}
tile('throne',require('./throne.cjs')());
atlas.save('src/stone.png');
require('node:fs').writeFileSync('src/stone.js','// Generated by node art/stage.cjs\nconst STONE = '+JSON.stringify(rects)+';\n');
