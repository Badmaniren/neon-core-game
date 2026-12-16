const { Surface } = require('./raster.cjs');
const { tone, int, random } = require('./sky.cjs');
const { floor, round, sin, cos, PI, max } = Math;

function tower(s, x, base, w, h, color, depth) {
  const roofH=round(h * (.23 + .19*random()));
  const y=base-h+roofH;
  const left=x-floor(w/2),right=left+w;
  const trim=tone(color,'ffce87',depth===2?.23:.16);
  const shade=tone(color,'0e1026',.42);
  const light=tone(color,'ffb361',depth===2?.7:.43);
  const dir=x > s.w/2?-1:1;
  const brim=dir===1?right:left;
  s.box(left,y,w,h-roofH,color);
  s.box(dir===1?left:x,y,round(w*.49),h-roofH,shade);
  s.line(brim,y,brim,base,trim);
  const top=base-h;
  if (int(0,3)) {
    s.poly(shade,left-2,y,x,top,right+2,y);
    s.poly(color,x,top,x+dir*w*.15,y,brim+dir*2,y);
    s.line(x,top,brim+dir*2,y,trim);
    s.line(x,top-9,x,top+9,shade);
    s.box(x-2,top-5,5,1,color);
    s.box(x-1,top,3,3,color);
    if(w>15){
      s.box(left-3,y-3,w+6,4,shade);
      s.box(left-3,y-4,w+6,1,trim);
      for (const edge of [left,right]) {
        s.poly(color,edge-3,y-3,edge,y-21,edge+2,y-3);
        s.line(edge,y-16,edge+1,y-5,shade);
        s.line(edge,y,edge,y+25,shade,2);
      }
    }
  } else {
    for(let i=left;i<=right;i+=5)s.box(i,y-int(4,10),3,11,color);
    s.box(left-2,y,w+4,3,shade);
    s.box(left,y+4,w,1,trim);
  }
  const length=max(3,round(w*.6)), spacing=w<15?4:7;
  for(let j=y+9;j<base-length;j+=length+12) {
    for(let i=left+3;i<right-2;i+=spacing){
      const lit=random()<.28;
      s.box(i-1,j+1,3,length,shade);
      s.box(i,j,1,length+2,shade);
      if(lit){
        s.box(i,j+3,1,int(1,length-2),light);
        if(w>22) s.box(i+1,j+5,1,int(1,length-4),trim);
      }
      if(w>14)s.line(i-2,j+length,i-2,j+length+3,trim);
    }
    s.box(left-2,j+length+5,w+4,3,shade);
    s.box(left-1,j+length+5,w+2,1,trim);
  }
  if(depth===2){
    for(let k=0;k<w*.6;k++)s.box(left+int(0,w-2),int(y,base),int(1,3),1,trim);
  }
}

function bridge(s,x1,x2,y,c) {
  const shade = tone(c,'22152e',.33);
  const trim = tone(c,'ed9360',.23);
  s.box(x1,y,x2-x1,8,c);
  s.box(x1,y,x2-x1,1,trim);
  for(let x=x1;x<x2;x+=5)s.box(x,y-3,2,4,c);
  for(let x=x1;x<x2;x+=62){
    for(let u=-30;u<=30;u++){
      const top = y + 12 + 36*(1-Math.sqrt(1-(u/30)**2));
      s.box(x+31+u,y+5,1,top-y-6,c);
      s.dot(x+31+u,top-1,shade);
    }
    s.box(x-5,y,10,s.h-y,c);
    s.box(x-3,y+14,5,s.h-y-14,shade);
    s.box(x-7,y+7,14,4,shade);
    s.box(x-7,y+8,14,1,trim);
  }
}

function basilica(s,x,base,w,h,c) {
  const l=x-w/2, r=x+w/2, y=base-h;
  const shade=tone(c,'100e23',.58), trim=tone(c,'eb8961',.24);
  s.box(l,y,w,h,c);
  s.poly(c,l,y+1,x,y-55,r,y+1);
  s.path(trim,l,y,x,y-55,r,y);
  s.path(shade,l+3,y,x,y-50,r-3,y);
  s.box(x-1,y-75,3,23,shade);
  s.box(x-6,y-65,13,2,shade);
  for(let i=-2;i<=2;i++){
    const a=x+i*13;
    s.poly(shade,a-4,y+93,a-4,y+43,a,y+32,a+4,y+43,a+4,y+93);
    s.line(a-1,y+43,a-1,y+91,trim);
    if(random()>.35)s.box(a,y+48,2,40,'cc6b50');
  }
  for(const [r,col] of [[23,shade],[21,trim],[20,shade],[17,'8f4351'],[14,'bf634f']])s.oval(x,y+2,r,r,col);
  for(let a=0;a<PI*2;a+=PI/6){
    s.line(x,y+2,x+cos(a)*19,y+2+sin(a)*19,c,2);
    s.oval(x+cos(a)*13,y+2+sin(a)*13,2,2,trim);
  }
  s.oval(x,y+2,7,7,shade);
  s.oval(x,y+2,4,4,'ff9a52');
  for(const side of [-1,1]){
    const edge=x+w/2*side;
    for(let k=0;k<3;k++){
      const x0=edge+side*(19+k*10);
      s.poly(c,edge,y+8+k*19, x0,y+62+k*19, x0,y+86+k*19, edge,y+22+k*19);
      s.line(edge,y+8+k*19,x0,y+62+k*19,trim);
    }
    tower(s,edge+30*side,base,17,h-32,c,2);
    tower(s,edge,base,23,h+int(39,85),c,2);
  }
}

function fog(s,top,bottom,color,strength) {
  for(let j=top;j<s.h;j++) {
    const t=Math.min(1,(j-top)/(bottom-top));
    for(let i=0;i<s.w;i++){
      const k=j*s.w+i;
      if(s.data[k])s.data[k]=tone(s.data[k],color,t*t*strength);
    }
  }
}
const far=new Surface(1408,512);
for(const [y,c] of [[240,'975061'],[297,'763e55'],[339,'512f4b']]){
  for(let x=0;x<far.w;x++){
    const top=y+12*sin(x*.024)+4*sin(x*.096)+3*cos(x*.2)+int(-2,2)+25*cos((x-704)*.022);
    far.box(x,top,1,500,c);
    if(random()<.12)far.poly(c,x-5,top+4,x+2,top-int(4,21),x+6,top+4);
  }
}
for(let x=0; x<far.w; x+=int(8,23)){
  const h=int(38,115)+round(24*cos(x*.044));
  tower(far,x,331,int(6,16),h,'6b3651',1);
  if(int(0,4)===0)tower(far,x+9,331,9,h+29,'6b3651',1);
}
fog(far,157,373,'f68968',.89);
far.save('src/spires.png');
const near=new Surface(1536,512);
bridge(near,0,1536,316,'30223e');
for(let x=0;x<near.w;x+=int(13,27)) {
  const bottom=int(368,415);
  near.box(x-10,bottom,30,190,'251b36');
  near.poly('2e203b',x-14,bottom+4,x,bottom-int(9,64),x+24,bottom+5);
}
basilica(near,463,420,100,206,'30203c');
basilica(near,1056,433,94,231,'34223d');
for(const x of [35,224,285,592,943,1240,1318,1493]){
  const h=int(155,255);
  tower(near,x,425,27,h,'342441',2);
  tower(near,x+22,425,14,h-37,'362441',2);
  tower(near,x-20,425,12,h-77,'362441',2);
}
for(let x=0;x<near.w;x+=int(17,46)) {
  tower(near,x,444,int(13,31),int(27,96),'29203a',2);
}
fog(near,208,385,'8e4756',.63);
fog(near,327,442,'110e26',.9);
near.save('src/city.png');
