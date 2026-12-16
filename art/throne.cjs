// Stonework in the middle distance of the throne room. The two wings are
// mirrored in the carving. Break the symmetry with chips and heat damage.
const { Surface, pen } = require('./raster.cjs');
const { int } = require('./sky.cjs');
const { cos, sin, PI } = Math;
const stone = ['171123','211426','2d192a','432334','673237','954641','c56a44','ea985e'];

function throne() {
  const s = new Surface(636,340);
  const centre = 318;

  function spire(x, y, width, height) {
    const g = pen(s,x,y);
    const w = width, tip = -height;
    g.poly(stone[0],-w,0,-w,tip*.5,-w*.48,tip*.55,0,tip,
      w*.48,tip*.55,w,tip*.5,w,0);
    g.poly(stone[3],0,tip+3,2,tip*.5,w-2,tip*.5,w-2,-12,1,-12);
    g.path(stone[5],0,tip,3,tip*.56,w,tip*.5,w,tip*.25);
    g.path(stone[4],0,tip,-3,tip*.56,-w,tip*.5,-w,-10);
    for(const d of [-1,1]) {
      g.line(stone[2],d*w*.55,tip*.44,d*w*.55,-12,2);
      g.line(stone[1],d*w*.36,tip*.4,d*w*.36,-12);
    }
    for(const i of [.5,.48,.24]) {
      g.line(stone[0],-w-3,tip*i,w+3,tip*i,4);
      g.line(stone[4],-w-2,tip*i-2,w+2,tip*i-2);
      g.line(stone[5],-w,tip*i-2,0,tip*i-2);
    }
  }

  for(const d of [-1,1]) {
    const g = pen(s,centre,0);
    // Narrow vanes emerge from the masonry at different heights.
    for(let i=0;i<9;i++) {
      const x = 91+i*18, y = 179+i*7+int(-6,6);
      spire(centre+d*x,315,8,315-y);
    }
    for(let i=9;i>=0;i--) {
      const x = d*(90+i*14), y = 125+i*14;
      const tx = d*(172+i*9+int(-4,4)), ty = 45+22*i+int(-4,5);
      const a = d*(54+i*7), b = 209+i*11;
      g.poly(stone[0],a,b-19,x,y,tx,ty,tx-d*25,ty+48,x+d*24,y+12,a,b+15);
      g.poly(stone[3],a,b-17,x,y+2,tx-d*4,ty+6,x+d*14,y+4,a,b+2);
      g.poly(stone[2],a,b+2,x+d*14,y+4,tx-d*6,ty+10,x+d*21,y+11,a,b+12);
      g.path(stone[5],a,b-17,x,y,tx,ty);
      g.path(stone[4],tx-d*6,ty+12,x+d*11,y+7,a,b+7);
      g.line(stone[6],tx-d*13,ty+13,tx,ty);
    }
    spire(centre+d*72,316,15,275);
    spire(centre+d*97,324,9,205);
    spire(centre+d*248,331,10,152);
    g.poly(stone[0],0,120,d*20,153,d*61,110,d*58,308,0,308);
    g.poly(stone[2],0,146,d*26,168,d*54,136,d*43,295,0,295);
    g.poly('501e2c',0,172,d*21,192,d*36,183,d*32,277,0,277);
    for(let i=1;i<=3;i++) {
      const x = i*8;
      g.poly('391329',d*x,191,d*(x+6),192,d*(x+3),281,d*(x-3),283);
    }
    g.path(stone[4],0,125,d*22,155,d*55,129,d*49,250);
    g.path(stone[5],0,139,d*21,159,d*57,118);
    g.path(stone[3],0,160,d*24,178,d*38,166,d*35,272);
    // Armrest and the steps descending on either side of the dais.
    g.poly(stone[0],d*42,253,d*80,222,d*88,240,d*80,323,d*36,323);
    g.poly(stone[2],d*42,253,d*77,229,d*75,300,d*51,300);
    g.path(stone[5],d*43,251,d*80,222,d*88,239);
    g.path(stone[3],d*42,257,d*72,240,d*67,294);
    for(let i=0;i<12;i++) {
      const x = 86+i*19, y = 269+i*5;
      g.poly(stone[0],d*x,y,d*(x+25),y,d*(x+25),339,d*x,339);
      g.line(stone[3],d*x,y,d*(x+25),y);
      g.line(stone[2],d*x,y+3,d*(x+25),y+3);
    }
  }

  // A split crown and a recessed disc recall the eclipse above the dais.
  const g=pen(s,centre,161);
  for(let i=0;i<21;i++) {
    const a=PI*(.9+i*.06);
    const r=i%5===0?61:i%2?45:51;
    g.line(stone[0],cos(a)*32,sin(a)*32,cos(a)*r,sin(a)*r,4);
    g.line(stone[5],cos(a)*34,sin(a)*34,cos(a)*r,sin(a)*r);
  }
  for(const [r,c] of [[36,0],[34,4],[33,1],[29,5],[28,0],[26,2],[21,0],[18,1]]) {
    s.oval(centre,161,r,r,stone[c]);
  }
  for(const d of [-1,1]) {
    g.poly(stone[2],0,-16,d*9,1,d*25,-12,d*16,10,0,26);
    g.path(stone[6],0,-16,d*9,1,d*25,-12);
    g.path(stone[4],d*25,-12,d*16,10,0,26);
    g.path(stone[5],0,-6,d*7,8,0,20);
    g.line('ab573d',d*11,23,d*11,63);
    for(let i=0;i<3;i++)g.line(stone[4],d*(17+i*7),27,d*(17+i*7),60-i*6);
  }
  g.line(stone[0],0,24,0,96,4);
  g.line(stone[5],0,24,0,92);
  g.line(stone[7],0,0,0,12);
  for(let j=0;j<140;j++){
    const x=int(80,552), y=int(70,330);
    if(s.data[x+y*s.w])s.line(x,y,x+int(-4,3),y+int(1,6),stone[int(0,3)]);
  }
  return s;
}

module.exports = throne;
