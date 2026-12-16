const { Surface } = require('./raster.cjs');
const { ink, bronze, red, steel } = require('./armor.cjs');
const head = require('./heads.cjs');

function portrait() {
  const s = new Surface(32,32);
  s.poly(ink,2,32,4,25,12,21,16,13,23,23,28,26,30,32);
  s.poly(steel[1],8,24,20,23,28,29,28,32,7,32);
  s.poly(steel[4],4,27,11,24,17,27,8,31,3,30);
  s.path(steel[2],3,30,12,26,20,28);
  s.poly(red[1],1,24,10,16,24,20,26,26,22,30,12,26);
  s.poly(red[3],2,24,11,19,20,22,25,27,17,26,11,23);
  s.path(red[4],3,24,8,21,13,21,20,25);
  s.line(7,25,16,28,red[2]);
  head(s,'guard',17,13,-.085);
  return s;
}

function crest() {
  const s = new Surface(36,38);
  for (const [i,c] of [[0,ink],[1,bronze[3]],[2,bronze[1]],[3,'241426']]) {
    s.poly(c,18,i,36-i,6+i,34-i,25,18,38-i,2+i,25,i,6+i);
  }
  s.path(bronze[5],1,7,18,1,34,7);
  s.path(bronze[4],2,19,3,24,18,36,32,25,33,21);
  s.poly('642032',4,9,18,5,31,9,30,22,18,32,6,22);
  s.oval(18,16,11,11,'972935');
  s.oval(18,16,10,10,'411a2e');
  const p = portrait();
  for (let y=0;y<32;y++) for (let x=0;x<32;x++) {
    const color = p.data[y*32+x];
    if (color && y+Math.abs(x-16)*.79<29) s.dot(x+2,y+4,color);
  }
  s.path(bronze[4],11,29,18,34,27,27);
  s.poly(bronze[5],15,32,18,29,21,32,18,36);
  s.dot(18,32,red[3]);
  return s;
}

if (require.main === module) crest().save('src/crest.png');
module.exports = portrait;
