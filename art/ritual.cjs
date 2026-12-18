// Offline art for the two ritual poses. Use the same pixel brush and
// metals as the hero. Both screens share the plinth, banners and flames.
const { Surface } = require('./raster.cjs');
const { ink, bronze, steel, red } = require('./armor.cjs');

function inscription() {
  // Carve the letter silhouettes first to keep the bevel consistent across
  // vertical, diagonal and curved strokes. The middle gap fits the sword.
  const mask = new Surface(232,48);
  function letter(char,x,y,height) {
    const s = new Surface(20,height+3);
    const h=height, m=Math.round(h*.48);
    const stem=(u,v,w,k)=>s.box(u,v,w,k,ink);
    const stroke=(...coords)=>s.poly(ink,...coords);
    if (char==='A') {
      stroke(1,h,8,0,11,0,5,h);
      stroke(7,0,11,0,18,h,13,h);
      stem(4,m+2,10,2);
      stem(0,h-1,7,1); stem(11,h-1,9,1);
    }
    if (char==='S') {
      stroke(15,0,15,6,12,3,9,2,6,2,3,5,4,7,13,m,16,m+3,16,h-4,12,h,2,h,1,h-6,
        5,h-2,10,h-2,13,h-5,12,h-7,3,m,1,m-2,1,4,5,0);
    }
    if (char==='H' || char==='N') {
      for (const u of [2,13]) {
        stem(u,0,char==='N'?2:4,h);
        stem(u-2,0,char==='N'?6:8,1);
        stem(u-2,h-1,char==='N'?6:8,1);
      }
      if (char==='H') stem(5,m,9,2);
      else stroke(2,0,6,0,15,h-6,15,h+1,13,h+1,2,5);
    }
    if (char==='E' || char==='L') {
      stem(2,0,4,h);
      stem(0,0,8,1); stem(0,h-1,14,1); stem(5,h-2,9,1);
      stroke(10,h,16,h-6,15,h);
      if (char==='E') {
        stem(5,0,9,2);
        stroke(10,0,15,0,15,5);
        stem(5,m,7,2); stem(12,m-2,1,6);
      }
    }
    if (char==='B' || char==='D') {
      stem(2,0,4,h);
      stem(0,0,12,2);
      stem(0,h-2,12,2);
      const bowl=(y1,y2,width)=>{
        stroke(10,y1,width-3,y1+1,width,y1+4,width,y2-4,width-3,y2-1,10,y2,
          8,y2-2,width-6,y2-3,width-4,y2-5,width-4,y1+5,width-6,y1+3,8,y1+2);
      };
      if (char==='D') bowl(0,h,18);
      else {
        bowl(0,m+1,16);
        stem(4,m-1,8,2);
        bowl(m-1,h,18);
      }
    }
    mask.draw(s,x,y);
  }
  const heights={A:26,B:26};
  for (const [word,xs] of [['ASHEN',[3,25,46,69,88]], ['BLADE',[127,149,168,190,212]]]) {
    [...word].forEach((char,i)=>{
      const h=i===0 ? heights[char] : 21;
      letter(char,xs[i],35-h,h);
    });
  }
  const s=new Surface(mask.w,mask.h);
  for(let y=1;y<mask.h-1;y++) for(let x=1;x<mask.w-1;x++){
    const i=y*mask.w+x;
    if(!mask.data[i]) continue;
    const left=!mask.data[i-1], right=!mask.data[i+1], top=!mask.data[i-mask.w];
    const color=top?'fff8da':!mask.data[i+mask.w]?bronze[3]:left?'ffe8b3':
      right?bronze[4]:y<22?'fff0cb':y<24?'f4b669':y<29?'ffdf99':'eca15d';
    s.dot(x,y+2,ink);
    s.dot(x,y+1,'602736');
    s.dot(x,y,color);
  }
  // The inlaid point is aligned with both words, even at a two-pixel scale.
  const x=116;
  s.box(x-1,5,3,9,bronze[2]);
  s.line(x,4,x,14,bronze[4]);
  s.poly(steel[2],x-3,15,x+4,15,x+3,34,x,47,x-3,34);
  s.poly(steel[4],x-2,15,x,15,x,44,x-2,34);
  s.line(x+2,18,x+2,33,steel[5]);
  s.line(x,17,x,42,steel[3]);
  s.poly(bronze[2],x-10,10,x-4,14,x+5,14,x+11,10,x+9,16,x,18,x-9,16);
  s.path(bronze[4],x-10,10,x-4,14,x+4,14,x+10,10);
  for(const [cy,r] of [[5,3],[15,5]]){
    s.poly(bronze[4],x,cy-r,x+r,cy,x,cy+r,x-r,cy);
    s.poly(bronze[1],x,cy-r+1,x+r-1,cy,x,cy+r-1,x-r+1,cy);
    if (r===5) s.poly(red[3],x,cy-3,x+2,cy,x,cy+3,x-2,cy);
    s.dot(x,cy-1,bronze[5]);
  }
  return s;
}

function dais() {
  const s = new Surface(520,390);
  const cx = 260, foot = 294;
  for(const side of [-1,1]){
    // The long swallowtail drapes echo the red hangings on the edge walls.
    const x=cx+side*151;
    s.poly('240f20',x-15,22,x+15,22,x+15,121,x+10,118,x+10,134,x,156,x-12,132,x-15,138);
    s.poly('541729',x-13,22,x+13,22,x+13,112,x,147,x-13,121);
    s.poly(red[2],x-9,22,x+10,22,x+10,117,x,136,x-9,118);
    for(const [dx,h,color] of [[-7,91,red[1]],[-2,109,'661529'],[6,87,'631324'],[9,94,'9c2634']]){
      s.box(x+dx,23,2,h,color);
    }
    s.path('ba6941',x-10,36,x-10,112,x,134,x+10,112,x+10,36);
    s.poly(ink,x,77,x+11,95,x,113,x-11,95);
    s.path(bronze[3],x,79,x+9,95,x,111,x-9,95,x,79);
    s.line(x,88,x,102,bronze[4]);
    s.dot(x,93,bronze[5]);
    s.box(x-17,21,35,6,ink);
    s.box(x-16,22,33,2,steel[2]);
    s.box(x-14,22,29,1,'79515a');
    // Split tip, warm centre and a couple of falling embers.
    const fx=x;
    s.poly(red[4],fx-8,207,fx-8,193,fx-4,198,fx-1,184,fx+4,198,fx+7,193,fx+7,207);
    s.poly('ffac38',fx-5,207,fx-5,197,fx-1,201,fx,190,fx+5,207);
    s.poly('fff3a6',fx-3,207,fx+1,198,fx+3,207);
    s.box(fx+5,182+side,1,3,bronze[4]);
    s.dot(fx-4,177-side*3,red[4]);
  }

  // Two courses of cut stone. The top surface is foreshortened, with
  // the feet set on its centre line instead of on the front lip.
  for (const [y,half,h] of [[319,206,14],[304,181,15],[289,150,15]]) {
    s.box(cx-half,y,half*2,h,ink);
    s.box(cx-half+1,y,half*2-2,2,'84565a');
    s.box(cx-half+1,y+3,half*2-2,h-6,'36263c');
    s.box(cx-half+5,y+7,half*2-10,h-9,'261d32');
    for(let x=cx-half+10;x<cx+half-7;x+=32) {
      s.line(x,y+3,x-1,y+h-2,ink);
      s.line(x+2,y+3,x+1,y+7,'513245');
    }
    s.box(cx-half+2,y+1,half*2-4,1,'b66f53');
  }
  s.poly('392139',cx-151,284,cx+151,284,cx+175,305,cx-175,305);
  s.path(bronze[2],cx-175,304,cx-151,284,cx+151,284,cx+175,304);
  s.box(cx-174,304,348,1,bronze[4]);
  s.oval(cx,foot,128,10,bronze[3]);
  s.oval(cx,foot,123,9,'26152a');
  s.oval(cx,foot,106,7,'7e4340');
  s.oval(cx,foot,100,6,'1d1424');
  s.oval(cx,foot,53,4,ink);
  for (const side of [-1,1]) {
    const x=cx+side*126;
    s.poly('f2a058',x-11,foot,x,foot-4,x+11,foot,x,foot+4);
    s.line(x-6,foot,x+6,foot,bronze[5]);
    for (let i=0;i<3;i++) s.line(x+side*(12+i*7),foot+2,x+side*(14+i*7),foot-2,bronze[3]);
  }
  for(const [color,r] of [[ink,14],[bronze[3],12],[bronze[1],10],[red[3],6]]) {
    s.poly(color,cx-r,315,cx,315-r,cx+r,315,cx,315+r);
  }
  s.path(bronze[5],cx-8,315,cx,307,cx+8,315);
  s.poly('ff914a',cx,310,cx+2,315,cx,320,cx-2,315);
  return s;
}

if (require.main===module) {
  inscription().save('src/inscription.png');
  dais().save('src/dais.png');
}
module.exports={inscription,dais};
