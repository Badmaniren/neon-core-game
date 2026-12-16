const { pen } = require('./raster.cjs');
const { ink, bronze, red, bone, blue, ivory, steel, coal } = require('./armor.cjs');

function helm(g) {
  // Half-open armet with a split brass wing and one ember eye.
  const m=steel, a=bronze;
  g.poly(ink,-9,-5,-5,-10,2,-11,8,-8,10,-3,8,1,9,5,6,11,-4,9,-9,4);
  g.poly(m[1],-8,-4,-4,-9,2,-10,7,-7,8,-4,5,0,-3,7,-8,2);
  g.poly(m[2],-6,-6,-3,-9,3,-9,7,-7,9,-4,2,-2,-5,0);
  g.poly(m[3],-2,-8,3,-9,7,-7,9,-4,4,-3,-3,-2);
  g.poly(m[4],0,-9,4,-9,8,-6,7,-4,2,-6,-3,-5);
  g.path(m[5],-2,-9,2,-10,6,-8);
  g.line(m[1],-1,-6,1,-3);
  g.line(m[4],-2,-6,0,-3);
  g.poly(m[3],-3,-2,11,-4,10,-2,3,0,-4,0);
  g.line(m[5],3,-3,10,-4);
  g.poly(ink,-1,0,10,-2,9,3,2,5);
  g.line('fa6330',3,1,10,-1,2);
  g.line('ffef98',5,0,8,-1);
  g.dot('fffddf',8,-1);
  g.poly(m[2],-3,1,2,4,10,1,8,7,5,10,0,8);
  g.poly(m[4],3,4,10,1,8,6,5,9);
  g.path(m[5],3,4,9,2,8,5);
  g.line(m[1],5,5,5,7);
  g.line(m[1],7,4,7,5);
  g.line(a[3],-1,5,3,8);
  g.poly(a[2],-1,3,-7,3,-13,-3,-8,-2,-16,-11,-7,-7,-4,-4,-6,-12,-1,-6);
  g.path(a[4],-14,-10,-6,-6,-2,-1,-5,-11,-1,-6,0,0);
  g.path(a[5],-13,-9,-7,-6,-3,-2);
  g.path(a[1],-10,-4,-4,0,-9,-1,-4,3);
  g.line(a[4],-10,-2,-6,1);
  g.line(ink,-3,-1,-3,4,3);
  g.line(a[4],-3,0,-3,2,2);
  g.dot(a[5],-4,0);
}

function skull(g) {
  const m=bone;
  g.poly(ink,-9,-6,-2,-10,6,-9,10,-5,10,2,7,4,7,9,-3,8,-9,1);
  g.poly(m[2],-7,-5,1,-9,7,-7,9,-4,7,2,2,6,-5,4);
  g.poly(m[4],-1,-7,5,-8,9,-5,10,-1,4,-1,2,3,0,3,-3,-1);
  g.path(m[5],0,-7,5,-7,8,-5);
  g.line(m[1],3,-7,5,-4);
  g.line(m[3],5,-5,5,-3);
  g.poly(ink,-1,-2,6,0,4,3,0,3);
  g.line('fe7a31',2,1,4,1);
  g.dot('fff2a6',4,1);
  g.poly(m[4],7,0,9,4,6,3);
  g.line(m[3],1,4,7,5,2);
  g.line(m[4],1,7,6,8);
  g.line(ink,4,4,4,6);
  g.line(ink,6,5,6,7);
  g.poly(coal[1],-12,7,-12,-3,-8,-10,0,-12,6,-9,-2,-6,-4,-1,-2,6);
  g.path(coal[3],-11,0,-8,-8,-1,-11,5,-9,-1,-8,-5,-3,-4,2);
  g.path(coal[4],-6,-8,-2,-10,3,-10);
  g.line(coal[2],-10,-3,-9,5,3);
  g.path(bronze[4],-4,0,-5,4,-2,6);
}

function specter(g) {
  g.poly(blue[0],-13,6,-11,-4,-17,-12,-5,-10,1,-13,9,-9,12,0,8,8,0,10);
  g.poly(blue[2],-12,4,-9,-6,-14,-11,-5,-8,2,-12,8,-8,10,-4,2,-6,-5,4);
  g.path(blue[3],-12,-10,-6,-8,1,-11,7,-8,10,-5);
  g.line(blue[4],1,-11,6,-9);
  g.poly(blue[4],-3,-4,4,-7,9,-4,9,1,5,10,0,4);
  g.poly(blue[5],4,-6,9,-3,6,2,5,7,3,0);
  g.poly(blue[0],-1,-2,5,0,2,3);
  g.line(blue[0],7,-1,9,-2);
  g.path(blue[2],1,-5,5,-2,6,-5);
  g.line(blue[2],4,4,5,7);
  g.line(blue[5],-4,-2,0,-7);
  g.path(blue[3],-10,4,-9,0,-6,-1,-7,5);
}

function crown(g,boss) {
  const m=boss?bronze:coal, a=boss?ivory:bronze;
  g.poly(ink,-10,-2,-7,-10,0,-14,8,-10,11,-2,9,7,4,11,-7,9);
  g.poly(m[2],-9,-4,-4,-10,2,-12,8,-9,9,-3,5,7,-7,7);
  g.poly(m[3],0,-11,6,-9,9,-4,6,-1,0,-4);
  g.poly(m[1],-5,-8,-1,-11,0,-5,-3,3);
  g.poly(ink,-4,-4,5,-1,11,-4,9,6,5,11,0,6);
  g.line('eb3f23',0,0,4,1,2);
  g.line('fffaa6',2,0,4,1);
  g.line('ff8040',8,0,9,-1);
  g.poly(m[3],4,-2,7,-2,5,7);
  g.path(a[4],-7,-5,4,-2,10,-5);
  g.path(a[3],-3,1,1,5,4,9,9,4);
  g.line(a[5],6,-2,6,1);
  g.line(m[4],-6,-1,-6,5);
  for(const side of [-1,1]){
    const x=side*7;
    g.poly(a[2],x,0,x+side*8,-6,x+side*10,-19,x+side*5,-12,x,-9);
    g.poly(a[3],x,-3,x+side*7,-6,x+side*9,-17,x+side*4,-8);
    g.path(a[5],x,-2,x+side*5,-8,x+side*9,-18);
    g.path(a[1],x+side*3,-6,x+side*7,-9,x+side*7,-11);
    if(boss) {
      g.poly(a[3],x,-8,x+side*4,-22,x-side*2,-12);
      g.line(a[5],x-side*1,-13,x+side*4,-22);
    }
  }
  if(boss){
    for(const i of [-5,1,6]){
      const top=i===1?-26:-20;
      g.poly(a[3],i-4,-7,i,top,i+4,-7);
      g.line(a[5],i,top,i+2,-7);
      g.line(a[1],i,-13,i-1,-7);
    }
    g.path(a[5],-7,-10,3,-5,10,-9);
    g.line(ink,3,-6,3,-9,3);
    g.line('ff5e35',3,-9,3,-6);
    g.dot('fff8bb',3,-8);
  }
}

function head(s,kind,x,y,pitch) {
  const g=pen(s,x,y,pitch);
  if(kind==='guard') helm(g);
  else if(kind==='stalker') skull(g);
  else if(kind==='wraith') specter(g);
  else crown(g,kind==='boss');
}
module.exports=head;
