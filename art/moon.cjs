// A colder gallery between the sunset rooftops and the red throne room.
const { Surface } = require('./raster.cjs');
const { glow, random, int, tone } = require('./sky.cjs');
const { abs, sin, cos, hypot, max, min, round, PI } = Math;
const w=1280,h=512,cx=640,cy=182;
const sky=new Surface(w,h);
const palette=['0b0f25','151530','29294f','41486e','608cac','78bcbc','4e6a8c','312444'];
const stops=[0,84,151,213,291,354,412,512];

let index=1;
for (let y=0;y<h;y++) {
  if(y>stops[index])index++;
  const step = Math.round(140*(y-stops[index-1])/(stops[index]-stops[index-1]))/140;
  const base=tone(palette[index-1],palette[index],step);
  for (let x=0;x<w;x++) {
    sky.dot(x,y,tone(base,'17102e',(abs(x-cx)/cx)**2*.67));
  }
}
glow(sky,cx,cy+65,214,'74cde8',.68,1.46);
glow(sky,cx,cy,114,'c7f5ee',.6);
for(let band=0;band<4;band++) {
  const start=band%2?158:83;
  for(let x=0;x<w;x++) {
    const wave=sin(x*.014+band*1.37)*28 + cos(x*.03+band*4)*8 + sin(x*.0043)*32;
    const depth=.5+.32*cos(x*.021+band*7.6)+.2*sin(x*.011+band*8);
    const length=44+28*sin(x*.07+band)+int(-5,16);
    const bottom=round(start+44+wave*.8+12*band);
    const color=band===2?'9a87fc':'64e4dc';
    for (let k=0;k<length && k<=bottom;k++) {
      const y=bottom-k;
      const old=sky.data[y*w+x];
      const v=(1-k/length)**2*depth;
      sky.dot(x,y,tone(old,color, (.18+random()*.04)*v*min(1,(k+1)*.18)));
    }
  }
}
for(let i=0;i<1100;i++) {
  const x=int(4,w-5),y=int(3,289);
  const a=random()**3;
  const k=tone(sky.data[y*w+x],'ffefcc',.07+.81*a);
  if(a>.87&&y<240){
    sky.line(x-1,y,x+1,y,k);
    sky.line(x,y-2,x,y+2,k);
    if(i%6===0)glow(sky,x,y,8,'98edff',.36);
  }
  sky.dot(x,y,k);
}
for(let band=0;band<5;band++) {
  for(let i=0;i<24;i++){
    const x=int(0,w-1), y=int(190,343)-12*band;
    const size=int(20,136);
    if(abs(x-cx)<size+36 && abs(y-cy)<53) continue;
    const base=sky.data[y*w+x];
    const color=tone(base,'191a3a',.31+random()*.34);
    const trim=tone(base,'8abfcd',.29);
    const r=int(3,14);
    for(let j=-size;j<size;j++) {
      const xx=x+j,yy=y+round(5*sin(j*.036)+.052*j);
      const height=(1-(j/size)**2)*r*(.9+sin(j*.19)*.17+.2*random());
      sky.box(xx,yy-height,1,height,color);
      if(height>r*.42 && cos(j*.027)>-.3)sky.dot(xx,yy,trim);
    }
  }
}
// Crescent rim, fine orbit lines and a trail of bright stars.
const r=35;
glow(sky,cx,cy,r+33,'87eaf3',.69);
for(let y=cy-r-1;y<=cy+r+1;y++)for(let x=cx-r-1;x<=cx+r+1;x++) {
  const d=hypot(x-cx,y-cy);
  if (d>r+1) continue;
  const dark=hypot(x-cx-11,y-cy+7);
  if (d>r) sky.dot(x,y,'a7e1e6');
  else if(dark>r-1){
    const grain=.9-.4*cos(y*.57)*random();
    sky.dot(x,y,tone('8ce8f3','fffad6',grain));
  }else {
    const a=(.5+.5*(y-cy)/r)**2;
    const c=tone('18112d','4f4087',a*.93);
    sky.dot(x,y,tone(c,'83c8de',.22*max(0,d-r+3)));
  }
}
for (const radius of [44,50,73]){
  for(let i=0;i<1050;i++){
    const t=i/1050*2*PI;
    if(sin(t*4+radius*.080)<-.4) continue;
    const x=round(cx+cos(t)*radius),y=round(cy+sin(t)*radius);
    sky.dot(x,y,tone(sky.data[y*w+x],'a7fcfc',radius===50?.64:.33));
  }
}
for (let j=0;j<12;j++) {
  const t=j*Math.PI/6;
  const x=round(cx+cos(t)*50),y=round(cy+sin(t)*50);
  const col=j%3?'8ed5da':'ffedbd';
  sky.path(col,x,y-4,x+2,y,x,y+4,x-2,y,x,y-4);
  if(j%3===0){
    glow(sky,x,y,16,'6bdafa',.6);
    sky.line(x-5,y,x+5,y,'a2dbdf');
    sky.line(x,y-10,x,y+10,'cffcff');
    sky.dot(x,y,'fffcd7');
  }
}
sky.save('src/sky-moon.png');
