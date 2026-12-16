// Base art is 48 dp in a legacy icon and centered in the safe zone of
// Android's 108 dp adaptive icon. All densities share the same pixel grid.
const { Surface } = require('./raster.cjs');
const portrait = require('./crest.cjs');
const { bronze:a, red, ink } = require('./armor.cjs');
const { sin, cos, hypot, PI } = Math;

function seal() {
  const s=new Surface(48,48);
  for (let i=0; i<39; i++) {
    const t = i * 2 * PI / 39;
    const r = [23,21,22,20][i%4];
    s.line(24+sin(t)*16,23+cos(t)*16,24+sin(t)*r,23+cos(t)*r,i%3 ? a[3]:a[4]);
  }
  for (const [r,c] of [[19,'bc362d'],[18,'f65c2c'],[17,'ffb745'],[16,'fff0a0'],[15,'541e35'],[14,'1e1329']]) {
    s.oval(24,23,r,r,c);
  }
  s.oval(27,21,13,13,'2f1830');
  s.poly(ink,3,36,14,30,34,31,45,39,24,47);
  s.poly(red[2],5,36,13,30,33,33,42,39,24,45);
  s.path(red[4],5,35,13,30,30,32,40,38);
  s.draw(portrait(),8,8);
  s.poly(ink,6,36,24,42,42,36,24,47);
  s.path(a[4],5,35,24,42,43,35);
  s.poly(a[4],20,42,24,39,28,42,24,46);
  s.line(24,41,24,44,a[5]);
  return s;
}

const emblem=seal();
function icon(size, variant) {
  const image = new Surface(size, size);
  const adaptive = variant === 'foreground';
  const extent = Math.round(size * (adaptive ? .66 : .97));
  const offset = (size - extent) / 2;
  if (!adaptive) {
    image.box(0,0,size,size,'211026');
    image.oval(size*.5,size*.5,size*.44,size*.44,'441326');
  }
  image.draw(emblem,offset,offset,extent/emblem.w);
  if (variant === 'round') {
    for(let y=0; y<size; y++) for(let x=0; x<size; x++){
      if (hypot(x+.5-size*.5, y+.5-size*.5)>size*.5) image.dot(x,y,0);
    }
  }
  return image;
}
module.exports = icon;
