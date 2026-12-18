const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { heroActions, enemyActions } = require('../art/poses.cjs');

const read = filename => fs.readFileSync(path.resolve(__dirname, '..', filename));
const readTable = (filename, name) => vm.runInNewContext(read('src/' + filename) + '\n' + name);
const sheets = [
  ['actors',heroActions,['greatsword','daggers','hammer']],
  ['foes',enemyActions,['warden','wardenBare','stalker','stalkerBare','wraith','boss']]
];

function imageSize(name) {
  const bytes = read('src/' + name + '.png');
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', name);
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  assert.ok(width > 0 && height > 0 && width <= 2048 && height <= 2048, name);
  return { width, height };
}

function checkRect(label, dimensions, [x, y, w, h]) {
  assert.ok([x, y, w, h].every(Number.isInteger), label);
  assert.ok(w > 0 && h > 0 && x >= 0 && y >= 0, label);
  assert.ok(x + w <= dimensions.width && y + h <= dimensions.height, label);
}

test('every actor action has a complete sequence, valid pivots and bounded flash masks', () => {
  const atlas = readTable('atlas.js', 'ATLAS');
  assert.deepEqual(Object.keys(atlas).sort(),sheets.flatMap(s=>s[2]).sort());
  for (const [sheet, actions, sets] of sheets) {
    const size = imageSize(sheet);
    for (const set of sets) for (const [action, count] of Object.entries(actions)) {
      const frames = atlas[set][action];
      assert.equal(frames.length, count, set + '/' + action);
      for (const frame of frames) {
        checkRect(set + '/' + action, size, frame);
        const [, , w, h, ox, oy] = frame;
        assert.ok(w <= 192 && h <= 192 && Number.isInteger(ox) && Number.isInteger(oy));
        if (action === 'roll' || action === 'knockdown') {
          assert.ok(Math.abs(h-oy) <= 2, set + '/' + action + ' loses ground contact');
        }
        if (actions === heroActions && ['land','touchdown','brace','plant','strideOut','skid','idle','pushOff','parry','wounded','fallDeath'].includes(action)) {
          assert.equal(h-oy,1,set + '/' + action + ' must rest on the floor');
        }
        if (action === 'brace') assert.equal(w-ox,17,'the palm stays against the wall');
        if (action.startsWith('swing') || (action === 'strike' && !set.endsWith('Bare'))) {
          const [tx, ty] = frame.slice(6);
          assert.ok(tx + ox >= 0 && tx + ox < w && ty + oy >= 0 && ty + oy < h, set + '/' + action);
          if (set !== 'wraith') assert.ok(h - oy <= 5, set + ' strike clipping below the floor');
        }
      }
    }
  }
});

test('the first step and jump meet at shared poses, one-shots change on every frame', () => {
  const atlas=readTable('atlas.js','ATLAS');
  for (const set of ['greatsword','daggers','hammer']) {
    const a=atlas[set];
    assert.deepEqual(a.rise.at(-1),a.fall[0]);
    assert.deepEqual(a.pushOff[0],a.idle[0]);
    assert.deepEqual(a.pushOff.at(-1),a.run[2]);
    assert.deepEqual(a.climb[0],a.hang[0]);
    assert.deepEqual(a.climb.at(-1),a.rise.at(-1));
    assert.deepEqual(a.touchdown.at(-1),a.run[4]);
    for (const action of ['pushOff','touchdown','rise','fall','climb','wounded','parry','fallDeath']) {
      const unique=new Set(a[action].map(r=>r.slice(0,4).join()));
      assert.equal(unique.size,a[action].length,set+'/'+action);
    }
  }
});

test('simultaneous combat captions occupy separate positions, including near the edge', () => {
  const g=require('./support/game.cjs')();
  for (const x of [40,398,755]) {
    const list=g.WORLD.floatTexts;
    list.length=0;
    for (const text of ['46!','Кровотечение','41','Громовой удар','41']) {
      g.addFloatText(g.cam.x+x,330,text,'#ffffff',text.length>3);
    }
    assert.equal(list.length,5);
    for (const [i,a] of list.entries()) {
      assert.ok(a.x-a.width/2>=g.cam.x && a.x+a.width/2<=g.cam.x+800);
      for (const b of list.slice(i+1)) {
        assert.ok(Math.abs(b.y-a.y)>=17 || Math.abs(b.x-a.x)>=(a.width+b.width)/2);
      }
    }
  }
});

for (const [sheet,,sets] of sheets) test(sheet+' rectangles have at least a one-pixel gutter', () => {
  const atlas = readTable('atlas.js','ATLAS');
  const rects = new Map();
  for (const set of sets) for (const frames of Object.values(atlas[set])) {
    for (const r of frames) rects.set(r.slice(0,4).join(),r);
  }
  const sorted = [...rects.values()].sort((a,b)=>a[1]-b[1]);
  for (let i=0; i<sorted.length; i++) {
    const [x,y,w,h] = sorted[i];
    for (let j=i+1; j<sorted.length && sorted[j][1]<=y+h; j++) {
      const [left,,width] = sorted[j];
      assert.ok(left>x+w || left+width<x, 'atlas pixels can bleed into the adjacent sprite');
    }
  }
});

test('scenery atlas covers all terrain, fixtures and background layers', () => {
  const tiles = readTable('stone.js', 'STONE');
  const size = imageSize('stone');
  for (const name of ['ledge160','ledge176','ledge192','ledge256','column','floor','portal',
    'shrine','brazier','post','axe','cleaver','barrel','rail','arch','edge','throne']) {
    checkRect(name, size, tiles[name]);
  }
  assert.equal(tiles.column[2], 48);
  for (const kind of ['stalker', 'warden', 'wraith', 'boss']) {
    for (const part of ['helm', 'plate', 'greave']) checkRect(kind+part, size, tiles[kind+part]);
  }
  for (const name of ['sky', 'sky-ember', 'sky-moon', 'hills', 'gallery', 'spires', 'city']) imageSize(name);
});

test('relic atlas contains space for all icons and seven twelve-frame animations', () => {
  const size = imageSize('relics');
  const icons = vm.runInNewContext(read('src/relics.js') + '\nRelics.pool.map(r => r.icon)', {window:{}});
  assert.equal(icons.length, 12);
  assert.equal(new Set(icons).size, 12);
  assert.deepEqual(size, {width: 12*48, height: 8*48});
  for (const index of icons) checkRect('relic icon', size, [48*index,0,48,48]);
});

test('all runtime scripts, stylesheets and images are local and packaged', () => {
  const html = read('index.html').toString();
  const files = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1]).filter(file => !file.startsWith('#'));
  assert.ok(files.includes('src/game.js'));
  assert.equal(new Set(files).size, files.length);
  for (const file of files) {
    assert.match(file, /^src\/[a-z0-9.-]+$/);
    assert.ok(read(file).length, file);
  }
});

test('ritual props and lettering match the offline pixel brush and fit both hero poses', () => {
  const {inflateSync}=require('node:zlib');
  const {inscription,dais}=require('../art/ritual.cjs');
  for(const [name,generate,w,h] of [['inscription',inscription,232,48],['dais',dais,520,390]]){
    const surface=generate();
    assert.deepEqual(imageSize(name),{width:w,height:h});
    assert.equal(surface.w,w);
    assert.equal(surface.h,h);
    // Compare actual pixels, not compressor output across Node versions.
    const png=read('src/'+name+'.png');
    const start=png.indexOf('IDAT');
    assert.ok(start>4);
    const raw=inflateSync(png.subarray(start+4,start+4+png.readUInt32BE(start-4)));
    const row=4*w+1;
    assert.equal(raw.length,row*h);
    for(let y=0;y<h;y++){
      assert.equal(raw[row*y],0);
      for(let x=0;x<w;x++) assert.equal(raw.readUInt32BE(y*row+1+4*x),surface.data[y*w+x]);
    }
  }
  const plate=dais();
  const poses=readTable('atlas.js','ATLAS').greatsword;
  for(const [,,w,h,ox,oy] of [poses.idle[0],poses.fallDeath[6]]){
    assert.ok(260-ox*2>0 && 260+(w-ox)*2<plate.w);
    assert.ok(294-oy*2>0);
    assert.equal(h-oy,1);
    assert.equal(plate.data[294*plate.w+260]&255,255);
  }
});
