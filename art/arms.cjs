const { pen } = require('./raster.cjs');
const { ink, bronze, steel, blue, red, bone, ivory } = require('./armor.cjs');

function blade(g, len, m, a, tooth) {
  const width = len > 40 ? 4 : 3;
  const tip = len-9;
  g.poly(ink,4,-width-2, tip,-width, len+1,0, tip,width, 4,width+2);
  g.poly(m[4],5,-width, tip,-width+1, len,0, tip,width-1, 5,width);
  g.poly(m[2],6,0,len-2,0,tip,width-2,7,width-1);
  g.line(m[5],8,-width,tip,-width+1);
  g.line(m[5],tip,-width+1,len,0);
  g.line(m[5],8,width,tip,width-1);
  g.line(m[1],10,0,tip-2,0);
  g.line(m[3],18,-1,tip-5,-1);
  g.line(m[5],tip-3,-2,tip+2,-1);
  g.poly(a[3],7,-3,17,0,7,3);
  g.line(a[5],9,-2,15,0);
  if (tooth) {
    g.path(m[1],tip-4,-width+1,tip-6,-1,tip-7,-width+1);
    g.line(m[1],tip-12,width,tip-14,width-2);
  }
  for (const d of [-1,1]) {
    g.poly(ink,2,0,4,d*8,11,d*12,9,d*6,8,0);
    g.poly(a[3],3,0,5,d*7,10,d*10,7,d*5,8,0);
    g.path(a[5],7,0,7,d*6,10,d*10);
  }
  g.line(a[1],4,0,8,0,5);
  g.line(a[4],5,0,7,0,3);
  g.dot(red[4],6,0);
}

function weapon(s,kind,hand,angle,depth=1) {
  const g=pen(s,...hand,angle,1,depth);
  const long=kind==='hammer'||kind==='axe'||kind==='maul';
  const m=kind==='ghost'?blue:steel;
  const a=kind==='ghost'?blue:bronze;
  const tail=long?-14:kind==='daggers'?-5:-9;
  const end=long?41:7;
  g.line(ink,tail,0,end,0,5);
  g.line(a[2],tail,0,end,0,3);
  g.line(a[4],tail,-1,end,-1);
  g.line(a[3],tail,0,tail+1,0,5);
  g.dot(a[5],tail,-1);
  for(let i=tail+3;i<end-1;i+=4)g.line(a[1],i,-1,i+1,1);
  if (kind==='greatsword'||kind==='daggers'||kind==='ghost') {
    blade(g,kind==='greatsword'?54:kind==='ghost'?33:28,m,a,kind==='greatsword');
  } else if(kind==='cleaver'){
    g.poly(ink,4,-5,19,-4,32,-11,29,0,21,4,5,4);
    g.poly(bone[2],5,-4,20,-3,31,-9,28,0,22,3,5,3);
    g.path(ivory[5],5,3,20,3,27,0,31,-9);
    g.line(bone[3],7,-2,18,-2);
    g.line(a[3],4,-7,5,6,3);
  } else if(kind==='axe'){
    g.poly(ink,26,-4,36,-2,47,-10,53,2,48,15,38,22,22,17,31,12,33,5);
    g.poly(m[2],28,-3,36,-1,47,-8,51,3,47,14,38,20,25,17,33,12,35,3);
    g.poly(m[4],49,-4,51,3,47,14,38,20,25,17,38,16,45,11,49,4);
    g.path(m[5],48,-6,51,4,47,14,38,20,26,17);
    g.line(a[4],34,3,42,13);
    g.line(a[2],35,0,41,0,7);
    g.line(a[5],36,-3,40,-3);
  } else if (long) {
    const k=kind==='maul'?1.23:1;
    const h=pen(s,...g.point(42,0),angle,k);
    h.poly(ink,-9,-12,7,-12,13,-5,13,6,8,12,-9,12,-12,9,-12,-8);
    h.poly(m[1],-8,-11,6,-11,11,-5,11,5,6,11,-9,11,-11,7,-11,-6);
    h.poly(m[3],-8,-10,6,-10,9,-6,-5,-6,-10,-2,-10,-7);
    h.line(m[5],-7,-10,6,-10);
    h.line(m[3],-9,8,8,8);
    for(const d of [-1,1]){
      h.line(a[3],-10,d*6,9,d*6,2);
      h.path(a[4],-6,d*10,-5,d*7,-5,d*3,-8,0);
      h.line(a[5],-2,d*6,7,d*6);
    }
    h.poly(a[4],-5,0,2,-5,9,0,2,5);
    h.poly(a[1],-3,0,2,-3,7,0,2,3);
    h.line('ff8446',0,0,4,0);
    h.dot('fff8bb',1,0);
    if (kind==='maul') h.poly(a[4],10,-5,21,0,10,4);
  }
}
module.exports=weapon;
