// A single small atlas for the altar, grimoire and world effects.
// Each 48px cell is authored at the game's native resolution.
const {Surface,pen} = require('./raster.cjs');
const {ink,steel,bronze:gold,red,blue,ivory} = require('./armor.cjs');
const {sin,cos,PI,round}=Math;
const tau=PI*2;
const ice=['181838','303064','4b54ac','5788d2','92e1ff','eeffff'];
const leaf=['112331','243746','366344','79b05b','b8e46a','f6ffbb'];
const star=['321a41','462358','7a468f','ab79d1','efbaff','fff4f8'];
const bone=['1d1528','4d2c35','ac5147','cf8061','f5cc91','fffad9'];
const flame=['541434','9e2030','e74330','fa7c2c','ffce55','fffee2'];
const teal=['101529','202f49','1c7178','29b19e','8cffe3','ffffcf'];
const blood=['210d22','55102d','981b3a','d31d41','ff5160','fff1bc'];
const cell=48;
const atlas=new Surface(12*cell,8*cell);
const brush=()=>new Surface(cell,cell,24,24);
function gem(s,x,y,r,p) {
  const g=pen(s,x,y);
  const h=r*1.22;
  g.poly(p[0],0,-h-2,r+1,0,0,h+2,-r-1,0);
  g.poly(p[2],0,-h,r,0,0,h,-r,0);
  g.poly(p[3],0,-h,r,0,0,3,-r,0);
  g.poly(p[4],0,-h,0,0,-r,0);
  g.path(p[5],-r+1,-1,-1,-h+1,2,-h+3);
  g.line(p[4],r-1,1,1,h-2);
  g.dot(p[5],-2,-2);
}
function gleam(s,x,y,tone=ivory[5],r=2) {
  s.line(x-r,y,x+r,y,tone);
  s.line(x,y-r-1,x,y+r+1,tone);
  s.dot(x,y,'ffffff');
}

function sword(s,x,y,angle,small=false) {
  const p=small?ice:steel, g=pen(s,x,y,angle,small?.8:1);
  const h=small?-29:-37;
  g.line(gold[1],0,0,0,14,5);
  g.line(gold[3],-1,0,-1,14,2);
  for(let i=4;i<=12;i+=4) g.line(gold[5],-1,i,1,i-1);
  g.poly(gold[2],-3,13,0,11,3,13,0,17);
  g.dot(gold[5],-1,13);
  g.poly(ink,0,h-1,6,h+10,5,-3,0,1,-5,-3,-6,h+10);
  g.poly(p[4],0,h,5,h+10,4,-4,0,-1,-4,-4,-5,h+10);
  g.poly(p[2],0,h,5,h+10,4,-4,0,-1);
  g.path(p[5],-4,-5,-5,h+10,0,h);
  g.line(p[5],0,h+6,0,-5);
  g.line(p[5],4,h+11,3,-6);
  g.path(gold[3],-3,-5,0,-15,3,-5);
  for (const side of [-1,1]) {
    g.poly(gold[2],0,2,9*side,0,13*side,-9,7*side,-5,0,-5);
    g.poly(gold[4],0,-2,7*side,-3,13*side,-9,8*side,-1,0,0);
    g.line(gold[5],1*side,-4,8*side,-5);
  }
  g.poly(red[3],-3,-2,0,-6,3,-2,0,1);
  g.line(gold[5],-2,-2,0,-4);
}
function hammer(s) {
  const g=pen(s,5,-6,.73);
  g.line(gold[1],0,-5,0,27,7);
  g.line(gold[3],-1,-4,-1,26,3);
  for(let i=12;i<=25;i+=4) g.line(gold[4],-2,i,1,i-2);
  g.line(gold[2],-3,25,3,25,4);
  g.line(gold[5],-3,24,3,24);
  g.poly(gold[1],-17,-8,-14,-10,-8,-7,8,-7,14,-10,17,-8,17,8,14,10,8,7,-8,7,-14,10,-17,8);
  g.poly(gold[2],-15,-8,0,-10,15,-8,15,7,0,9,-15,7);
  g.poly(gold[3],-12,-7,0,-11,12,-7,7,1,-7,1);
  for(let d of [-1,1]){
    g.poly(steel[2],d*9,-6,d*14,-10,d*17,-7,d*17,8,d*13,9,d*10,6);
    g.path(steel[5],d*16,6,d*16,-7,d*14,-9,d*10,-6);
    g.line(gold[4],d*10,-6,d*10,6,3);
    g.line(gold[5],d*10,-5,d*10,1);
    g.path(gold[4],d*4,-6,d*7,-4,d*7,5);
    g.line(gold[5],0,-10,d*6,-7);
  }
  gem(s,5,-6,5,flame);
  gleam(s,4,-8);
}
function spark(s) {
  const g=pen(s,0,0);
  for (let k=0;k<12;k++) {
    const a=tau*k/12, b=pen(s,0,0,a);
    if (k%3!==1) b.poly(blue[3],0,-21,2,-13,0,-9,-2,-13);
    b.dot(blue[5],0,-16);
  }
  g.poly(gold[3],0,-20,14,-20,3,-5,14,-6,-11,21,-4,3,-15,4);
  g.poly(teal[2],1,-18,12,-18,0,-3,11,-4,-9,18,-2,1,-13,2);
  g.poly(teal[4],1,-18,8,-18,-3,-1,9,-3,-8,16,0,-1,-13,2);
  g.path('ffffff',0,-17,-12,1,0,-2,-7,13);
  gleam(s,3,-14);
}
function fang(s) {
  for (let d of [-1,1]) {
    const g=pen(s,0,0);
    g.poly(gold[2],d*18,-11,d*13,-7,d*4,-5,d*6,17,d*15,11,d*18,3);
    g.poly(bone[4],d*16,-8,d*12,-6,d*10,13,d*15,7);
    g.path(bone[5],d*17,-10,d*16,3,d*12,10);
  }
  const g=pen(s,0,0);
  g.poly(blood[1],0,-20,12,-2,12,8,7,15,0,18,-8,15,-12,8,-12,-2);
  g.poly(blood[3],0,-19,11,0,11,7,5,14,0,16,-6,13,-10,7,-10,-2);
  g.poly(blood[2],1,-15,9,2,8,8,2,12,-7,9,1,4);
  g.poly(blood[4],0,-16,-1,-1,-7,8,-10,0);
  g.path('fff6b3',0,-16,-8,-1,-8,4);
  g.path(blood[4],3,12,8,9,10,5);
  gleam(s,-6,-1);
}
function roots(s) {
  const g=pen(s,0,0);
  for (const d of [-1,1]) {
    g.poly(gold[2],0,10,d*16,19,d*9,11,d*18,7,d*9,6,d*5,0,d*16,-9,d*19,-16,d*10,-10,d*3,-7,d*6,-18,0,-16);
    g.path(gold[4],d*14,16,d*2,7,d*8,-8,d*14,-10);
    g.path(gold[5],d*2,-3,d*9,-10,d*11,-11);
    g.line(gold[4],d*9,9,d*16,8);
    g.poly(leaf[3],d*20,-5,d*14,3,d*9,1,d*12,-4);
    g.poly(leaf[4],d*20,-5,d*9,1,d*12,-4);
    g.poly(leaf[4],d*15,-19,d*9,-11,d*7,-15,d*9,-19);
    g.dot(leaf[5],d*10,-16);
  }
  gem(s,0,-2,6,leaf);
  g.poly(leaf[3],-4,11,0,8,4,11,0,21);
  g.line(leaf[5],0,10,0,18);
  gleam(s,-3,-5);
}

function spur(s) {
  const g=pen(s,0,0);
  g.poly(red[2],-15,-15,-3,-10,-3,0,3,4,13,4,18,7,18,13,-10,13,-12,8);
  g.poly(steel[2],-14,-14,-4,-9,-4,1,5,5,14,5,17,10,-9,10);
  g.poly(steel[3],-13,-12,-4,-9,-4,1,-8,1);
  g.poly(steel[4],0,4,12,5,15,8,6,8);
  g.path(steel[5],-13,-14,-3,-9,-4,-2,3,4,14,5,17,9);
  g.path(gold[4],-18,-19,-10,-18,-3,-13,-4,-16,7,-8,-5,-11,-8,-5);
  g.poly(flame[3],-19,-19,-9,-17,-5,-13,8,-10,-4,-8,-12,-13);
  g.poly(gold[2],-14,-5,-4,-3,0,3,-9,5,-15,1);
  g.line(gold[5],-12,-4,-5,-2);
  g.line(gold[4],-6,3,3,5);
  g.line(gold[3],-9,12,18,12,3);
  g.line(gold[5],-4,11,15,11);
  for(let i=0;i<7;i++) pen(s,-12,7,i*tau/7).poly(flame[3],-3,3,0,10,3,3);
  s.oval(-12,7,5,5,red[2]);
  s.oval(-12,7,4,4,flame[4]);
  s.oval(-12,7,2,2,red[2]);
  gleam(s,-14,5,flame[5]);
  gleam(s,11,-4,flame[4],1);
  gleam(s,16,-11,flame[3],1);
}
function frost(s) {
  for(let j=0;j<6;j++) {
    const g=pen(s,0,0,tau*j/6);
    g.poly(ice[2],0,-22,3,-15,1,-7,-2,-9);
    g.poly(ice[4],0,-21,1,-11,0,-8,-2,-9);
    g.line(ice[5],0,-21,-1,-13);
    for(let d of [-1,1]) {
      g.poly(ice[3],d*8,-15,d*5,-8,0,-6,0,-10);
      g.path(ice[5],d*8,-15,d*2,-10,0,-10);
      g.line(ice[4],0,-7,d*6,-4);
    }
  }
  gem(s,0,0,8,ice);
  gleam(s,-3,-4,'ffffff',3);
}
function bell(s) {
  const g=pen(s,0,0,-.28);
  g.line(gold[4],0,-11,0,-17,7);
  g.line(gold[1],0,-16,0,-17,3);
  g.poly(gold[1],-18,9,-12,3,-10,-8,-4,-14,4,-14,11,-8,12,3,18,9,17,13,-17,13);
  g.poly(gold[3],-17,10,-10,2,-9,-8,-4,-13,4,-13,9,-7,11,4,16,10);
  g.poly(gold[4],-17,10,-12,5,-9,-8,-4,-13,1,-13,-4,-9,-5,3,-11,10);
  g.poly(gold[2],6,-10,9,-7,11,4,16,10,8,10,6,5);
  g.path(gold[5],-16,8,-11,4,-9,-8,-4,-13,3,-13);
  g.line(gold[1],-14,4,13,4,3);
  g.line(gold[5],-13,5,13,5);
  g.line(gold[4],-17,10,17,10,2);
  g.line(gold[5],-16,9,12,9);
  g.poly(gold[4],-4,13,3,13,1,17,-3,17);
  g.dot(gold[5],-2,15);
  gem(s,-1,-4,4,star);
  gleam(s,-6,-8);
  s.path(gold[4],-16,-10,-19,-6,-19,-1);
  s.path(gold[5],13,-7,17,-2,17,2);
}
function comet(s) {
  const g=pen(s,0,0);
  g.poly(star[2],-16,5,-14,-9,-10,-6,2,-20,2,-11,20,-21,12,-4,18,-5,5,8,-7,12);
  g.poly(star[4],-14,6,-12,-5,-9,-2,0,-16,-2,-6,17,-18,7,-2,13,-3,2,7);
  g.poly(star[5],-8,3,13,-14,0,4);
  gem(s,-5,6,11,star);
  for(let k=0;k<4;k++) pen(s,-5,6,k*tau/4+.22).poly(star[5],-3,0,0,-13,2,0);
  gleam(s,14,8,star[4]);
  gleam(s,-15,-15,star[5],1);
}
function aegis(s) {
  const g=pen(s,0,0);
  for (const d of [-1,1]) {
    g.poly(gold[3],0,-18,d*17,-12,d*16,3,d*13,9,0,20);
    g.poly(blue[d>0?1:2],0,-15,d*14,-10,d*13,3,d*10,8,0,17);
    g.path(gold[d>0?4:5],0,-18,d*17,-12,d*16,3,d*13,9,0,20);
    g.path(ice[4],0,-13,d*12,-9,d*11,2,d*9,7,0,15);
    g.poly(ice[3],0,6,d*6,2,d*10,-6,d*4,-2,0,-2);
    g.line(ice[5],d*3,2,d*8,-3);
    g.line(gold[4],d*4,-12,d*8,-18);
    g.dot(gold[5],d*14,5);
  }
  gem(s,0,-2,5,ice);
  gleam(s,-7,-12);
}
function lantern(s) {
  const g=pen(s,0,0);
  g.line(gold[3],0,-14,0,-19,6);
  g.line(gold[1],0,-16,0,-19,2);
  g.poly(teal[1],-13,-8,0,-16,13,-8,9,11,0,19,-10,11);
  g.poly(teal[2],0,-10,10,-8,7,10,0,14,-7,10,-10,-8);
  g.poly(teal[3],0,-8,7,-5,6,8,0,13,-6,8,-7,-5);
  g.poly(teal[4],-5,5,3,-8,2,-1,5,1,3,7,0,9,-3,8);
  g.poly(teal[5],-2,4,2,-2,1,5,0,7);
  for(const d of [-1,1]){
    g.poly(gold[3],0,-16,d*14,-9,d*13,-6,0,-9);
    g.path(gold[5],0,-16,d*14,-9,0,-10);
    g.path(gold[4],d*12,-7,d*9,11,0,16);
    g.path(gold[3],d*7,-8,d*6,10,d*10,10,0,19);
    g.line(gold[5],d*10,11,0,14);
    g.line(gold[5],d*12,-6,d*11,-1);
  }
  gleam(s,16,1,teal[4],1);
  gleam(s,-11,-8,ivory[5]);
  gleam(s,-16,9,teal[4],1);
}

function store(sprite,col,row=0) {
  atlas.draw(sprite,col*cell+24,row*cell+24);
}
const icons=[
  s=>{sword(s,9,9,-.64,true);sword(s,-9,9,.64,true);gleam(s,4,-9);},
  hammer,
  s=>{sword(s,-7,7,.78);gleam(s,9,-14);},
  spark,fang,roots,spur,frost,bell,comet,aegis,lantern
];
icons.forEach((draw,i)=>{
  const s=brush();
  draw(s);
  store(s.outline(ink),i);
});


// Looping canvas effects. The palettes and silhouettes distinguish a bonus
// on the player from burning, chilled and delayed damage on the enemy.
function fire(s,t) {
  const g=pen(s,0,0);
  for (let i=-3; i<=3; i++) {
    const x=i*5, base=14+sin(i*2)*3;
    const a=t*tau+i*2.39;
    const dx=sin(a)*6;
    const tip=-11+cos(a*2)*5+Math.abs(i)*4;
    g.poly(flame[1]+'a4',x-6,base,x-7,4,x+dx-4,tip-4,x+dx+3,tip+6,x+7,5,x+6,base);
    g.poly(flame[2],x-5,base,x-5,6,x+dx,tip-5,x+dx-1,tip+7,x+5,6,x+5,base);
    g.poly(flame[3],x-3,base,x+dx,tip+4,x+4,base);
    g.poly(flame[4],x-2,base,x+dx,tip+10,x+2,base);
    g.line(flame[5],x,base,x+dx*.46,base-6);
    const age=(t+i*.32+3)%1;
    s.box(x-dx*.33,9-age*31,2,2,age<.5?flame[4]:flame[3]);
  }
}
function rime(s,t) {
  for(let i=0;i<7;i++) {
    const a=(i-3)*.41;
    const length=12+cos(t*tau+i)*5;
    const g=pen(s,0,21,a);
    g.poly(ice[2]+'ae',-6,-5,-2,-length-7,1,-length-12,4,-8,2,-4);
    g.poly(ice[3],-5,-5,-2,-length,1,-length-11,3,-10,3,-6);
    g.poly(ice[4],-5,-5,1,-length-11,-1,-11);
    g.line(ice[5],-2,-length,1,-length-11);
  }
  for(let i=0;i<6;i++){
    const a=t*tau+i*1.46;
    const x=(i-2.5)*7+sin(a)*2,y=-15+sin(a+i)*6;
    if (sin(a*2)>.45) gleam(s,x,y,ice[5],1);
    else s.box(x,y,2,2,ice[4]);
  }
}
function spirit(s,t) {
  const a=t*tau;
  const g=pen(s,0,0);
  for(let j=-1;j<=1;j++){
    const dx=sin(a+j*2)*4;
    const tip=-18+cos(a*2+j)*4;
    g.poly(teal[2]+'d2',j*10-6,1,j*12+dx,tip+Math.abs(j)*8,j*9+4,-5,j*6+4,7);
    g.poly(teal[3],j*10-4,1,j*10+dx,tip+Math.abs(j)*9,j*8+3,7);
  }
  s.oval(0,3,12,12,teal[2]);
  s.oval(0,3,10,11,teal[4]);
  g.poly(teal[4],-7,-1,2+sin(a)*4,-17,4,-6,9,-1);
  gem(s,0,3,8,teal);
  gleam(s,0,3,teal[5],4);
  for (const d of [-1,1]) {
    g.path(gold[4],d*5,14,d*14,6,d*(15+3*sin(a)),-3);
    g.line(gold[5],d*7,13,d*13,7);
  }
  gleam(s,11+sin(a)*4,-11,teal[5],1);
  s.box(-12+cos(a)*3,-12,3,3,teal[4]);
}
function resonance(s,t) {
  for(let i=0;i<12;i++){
    const g=pen(s,0,0,(i+t)*tau/12);
    g.path(gold[4],-3,-17,0,-20,3,-17);
    g.line(gold[5],-4,-13,4,-13);
    g.dot(gold[3],0,-10);
  }
  for(let i=0;i<4;i++){
    const g=pen(s,0,0,tau*i/4);
    g.poly(gold[5],-2,0,0,-6-4*cos(t*tau),2,0,0,2);
  }
}
function ward(s,t) {
  for (let i=0;i<10;i++) {
    const a=i*tau/10;
    const g=pen(s,0,0,a);
    const light=sin(a+t*tau);
    g.poly(ice[3]+'46',-6,-19,0,-22,6,-19,0,-12);
    g.path(ice[4]+'99',-6,-19,0,-22,6,-19);
    if(light>.4) {
      g.path(ice[5],-6,-19,0,-22,6,-19);
      g.line(ice[4],0,-17,0,-14);
    }
  }
}
function impact(s,t) {
  for(let i=-3;i<=3;i++){
    const g=pen(s,0,20,i*.235);
    const h=round(13+cos(t*tau+Math.abs(i))*6+(3-Math.abs(i))*5);
    g.poly(star[2]+'aa',-7,2,0,-h-4,6,0);
    g.poly(star[4],-3,2,0,-h,3,0);
    g.line(star[5],0,0,0,-h+2);
    g.dot(star[5],2,-h-7);
  }
  s.box(-20,18,40,2,star[5]);
}
function mist(s,t) {
  for(let j=0;j<7;j++){
    const r=round((3+4*t)*(1-t*.25));
    const x=sin(j*7)*16*t, y=cos(j*7)*11*t+5-t*14;
    s.oval(x,y,r+1,r+1,'a2bee452');
    s.oval(x-1,y-1,r,r,'d5fcff89');
    s.oval(x-2,y-r+2,r-2,2,'ffffffbc');
  }
  for(let j=0;j<12;j++){
    const g=pen(s,0,0,j*tau/12);
    g.line(j%2?flame[4]:ice[4],0,-16*t,2,-22*t);
  }
}
[fire,rime,spirit,resonance,ward,impact,mist].forEach((draw,n) => {
  for (let i=0;i<12;i++) {
    const s=brush();
    draw(s,i/12);
    store(s,i,n+1);
  }
});
atlas.save('src/relics.png');
console.log('12 relics, 84 effect frames,',atlas.w,'×',atlas.h);
