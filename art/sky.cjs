// Painted in world pixels. Keep distant cloud and skyline detail low contrast
// so that ledges and enemy tells read in front of the sunset.
const { Surface, rgba } = require('./raster.cjs');
const { min,max,round,floor,sin,cos,hypot,abs,exp,PI } = Math;
const clamp = a=>max(0,min(1,a));
let seed = 73413;
function random() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }
function int(a,b) { return a + floor((b-a+1)*random()); }

function tone(a,b,t){
  const u=rgba(a),v=rgba(b),f=clamp(t);
  const channel=n=>round(((u>>>n)&255)*(1-f)+((v>>>n)&255)*f);
  return ((channel(24)<<24)|(channel(16)<<16)|(channel(8)<<8)|255)>>>0;
}
function glow(s,x,y,r,color,strength=1,stretch=1) {
  for (let j=max(0,floor(y-r));j<min(s.h,y+r);j++) {
    for (let i=max(0,floor(x-r*stretch));i<min(s.w,x+r*stretch);i++){
      const d=hypot((x-i)/stretch,y-j)/r;
      if(d<1) s.dot(i,j,tone(s.data[j*s.w+i],color,(1-d)**2*strength));
    }
  }
}

function sky(boss=false) {
  const w=1280,h=512,cx=w/2,cy=181;
  const s=new Surface(w,h);
  const colors=boss
    ? ['100c21','1c102a','511633','a12538','eb5032','ff9446','642540']
    : ['0e1028','1b1935','40274b','904058','e8755f','ffbc72','6a4162'];
  const stops=[0,92,171,252,320,384,512];
  let j=1;
  for(let y=0;y<h;y++){
    if(y>stops[j])j++;
    for(let x=0;x<w;x++) {
      const dither=(random()-.5)*.024;
      const c=tone(colors[j-1],colors[j],(y-stops[j-1])/(stops[j]-stops[j-1])+dither);
      const edge=(abs(x-cx)/w*2)**1.5;
      s.dot(x,y,tone(c,colors[0],edge*.68));
    }
  }
  glow(s,cx,cy+28,245,boss?'ff4f22':'fa8861',.65,1.55);
  glow(s,cx,cy,122,'ffad58',.84,1.2);
  for(let i=0;i<400;i++){
    const x=int(0,w-1),y=int(12,224);
    const color=tone(s.data[x+y*w],'ffebbd',random()*.7);
    s.dot(x,y,color);
    if (i%35===0){
      s.line(x-2,y,x+2,y,color);
      s.line(x,y-3,x,y+3,color);
      s.dot(x,y,'fff5dc');
    }
  }

  // Layered, ragged cloud shelves. Light catches the lower edges.
  for (let band=0;band<4;band++){
    for(let n=0;n<24;n++) {
      const x=int(0,w), y=int(95,326), radius=int(32,150);
      if(abs(y-cy)<55 && abs(x-cx)<85+radius)continue;
      const base = s.data[y*w+min(x,w-1)];
      const color=tone(base,colors[1],.18+random()*.44);
      const fire=tone(base,'ffb56e',.1+random()*.25);
      const height=int(5,16);
      const phase=random()*7;
      let jitter=0;
      for(let u=-radius;u<=radius;u++) {
        jitter=jitter*.78+random()-.5;
        const t=1-(u/radius)**2;
        const rise=(.65+.22*sin(u*.086+phase)+.11*cos(u*.23+phase)+.07*cos(u*.31))*t;
        const bottom=round(y+u*.025+2*sin(u*.047+phase)+jitter*.8);
        const high=round(rise*height+jitter);
        if(high<=0) continue;
        s.box(x+u,bottom-high,1,high,color);
        if(high>2 && sin(phase+u*.074)>.14) s.dot(x+u,bottom,fire);
        if(random()<.03)s.box(x+u,bottom+int(2,6),int(3,25),1,fire);
      }
    }
  }

  const r=boss?45:32;
  glow(s,cx,cy,r+53,'ffcc6a',.78);
  glow(s,cx,cy,14,'ffdc75',.66,22);
  for(let i=0;i<420;i++) {
    const a=random()*PI*2;
    const l=r+2+random()**3*14;
    const color=tone('ff5732','ffdb79',random());
    s.line(cx+cos(a)*r,cy+sin(a)*r,cx+cos(a)*l,cy+sin(a)*l,color);
  }
  for(let y=cy-r-8;y<=cy+r+8;y++)for(let x=cx-r-8;x<=cx+r+8;x++) {
    const d=hypot(cx-x,cy-y);
    const bg=s.data[y*w+x];
    if(d<r+7) s.dot(x,y,tone(bg,'ffb647',1-(d-r)*.14));
    if(d<r+3) s.dot(x,y,'fff39f');
    if(d<r+1) s.dot(x,y,'fff4ca');
    const shadow=hypot(cx-2-x,cy-2-y);
    if(shadow<r) {
      const color=tone('1a1027','5c2031',((y-cy)/r*.5+.5)**2*.85+random()*.04);
      s.dot(x,y,tone(color,'bf4335',max(0,shadow-r+2)*.33));
    }
  }
  for (const ray of [-1,1]){
    const x=cx+round(ray*r*.707),y=cy+round(ray*r*.707);
    glow(s,x,y,16,'fff69b',1);
    s.line(x-12,y,x+12,y,'ffdc85');
    s.line(x,y-10,x,y+10,'fff8d3');
    s.oval(x,y,2,2,'ffffdb');
  }
  // Broken astronomical markings, with a vertical axis under the eclipse.
  for (const radius of [r+17,r+21,r+46]) {
    for(let i=0;i<1080;i++) {
      const a=i*PI/540;
      if(sin(a*5+radius*.035)<-.44)continue;
      const x=round(cx+cos(a)*radius),y=round(cy+sin(a)*radius);
      s.dot(x,y,tone(s.data[y*w+x],'ffda8e',radius===r+17?.49:.28));
    }
  }
  for(const sign of [-1,1]){
    const y=cy+sign*(r+23);
    s.line(cx,y,cx,y+sign*23,'f7b377');
    s.path('ffe7a3',cx,y-6,cx+3,y,cx,y+6,cx-3,y,cx,y-6);
    s.dot(cx,y+sign*29,'ffe7a3');
  }
  for(let i=0;i<90;i++){
    const x=int(80,w-80),y=int(cy+16,cy+130);
    if(abs(x-cx)<r+9||random()<.5)continue;
    const span=int(3,24);
    s.box(x,y,span,1,tone(s.data[y*w+x],'ffce94',.32));
  }
  s.save(boss?'src/sky-ember.png':'src/sky.png');
}

if (require.main === module) sky();
if (require.main === module) sky(true);
module.exports={tone,int,random,glow};
