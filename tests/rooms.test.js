const test=require('node:test');
const assert=require('node:assert/strict');
const game=require('./support/game.cjs');

function layout(g, trial) {
  let seed=47033*(trial+1)%2147483647;
  const room=1+trial%2+3*(Math.floor(trial/2)%10);
  const label='room '+room+', seed '+seed;
  g.enterRoom(1);
  g.generateRoom(room,g.player,()=> (seed=seed*16807%2147483647)/2147483647);
  return label;
}

test('512 seeded ordinary halls have connected tiers, safe entrances and room for a roll', () => {
  const g=game(), {WORLD:w,player:p,Physics:f}=g;
  const key=new Set();
  for(let trial=0;trial<512;trial++) {
    const label=layout(g,trial);
    assert.notEqual(w.roomIndex%3,0);
    key.add(JSON.stringify(w.platforms));
    const walls=w.platforms.filter(a=>a.type==='wall').sort((a,b)=>a.x-b.x);
    assert.equal(walls[0].x+walls[0].w,0);
    assert.equal(walls.at(-1).x,w.roomWidth);
    for(let i=1;i<walls.length;i++) {
      const gap=walls[i].x-walls[i-1].x-walls[i-1].w;
      assert.ok(gap>=200,label+' has only '+gap+' px between columns');
    }
    const reachable=new Set(w.platforms.filter(q=>q.type==='floor'));
    for (const q of walls.slice(1,-1)) {
      assert.ok(q.h<=f.STEP_HEIGHT+p.h-14 && q.w>=p.w,label+' grip');
      assert.equal(q.y+q.h,w.FLOOR_Y);
      assert.ok(q.x>=p.x+p.w+160 && q.x+q.w<=w.portal.x-140,label+' entry or exit');
      assert.ok(q.x+q.w<w.shrine.x-120 || q.x>w.shrine.x+120,label+' altar');
    }
    const ledges=w.platforms.filter(q=>q.type==='plat').sort((a,b)=>b.y-a.y);
    for (const q of ledges) {
      assert.ok(!walls.some(a=>a.x+a.w>q.x && a.x<q.x+q.w),label+' blocked ledge');
      assert.ok([...reachable].some(a=>a.y>q.y && a.y-q.y<=f.STEP_HEIGHT &&
        Math.min(a.x+a.w,q.x+q.w)-Math.max(a.x,q.x)>=p.w*2),label+' unreachable tier');
      reachable.add(q);
    }
    for (const e of w.enemies) {
      assert.ok(Math.hypot(e.x+e.w/2-p.x-p.w/2,e.y+e.h/2-p.y-p.h/2)>255,label+' unsafe start');
      assert.ok([...reachable].some(a=>a.y===e.y+e.h && a.x<=e.x && a.x+a.w>=e.x+e.w),label+' unsupported enemy');
      assert.ok(!walls.some(a=>a.x<e.x+e.w && a.x+a.w>e.x),label+' enemy inside wall');
      for (const q of [w.shrine,w.portal]) {
        assert.ok(Math.hypot(e.x+e.w/2-q.x,e.y+e.h-q.y)>140,label+' blocked interaction');
      }
    }
  }
  assert.equal(key.size,512,'each layout in this sample should be distinct');
});

test('continuous walking and jumps visit every surface, altar and exit in both directions without relics or combat', () => {
  const traverse=require('./support/traverse.cjs');
  const g=game();
  let visits=0;
  for (const trial of [0,1,2,4,7,9,11,13,16,19,32,50]) {
    const label=layout(g,trial);
    g.WORLD.enemies=[];
    visits+=traverse(g,label);
  }
  assert.ok(visits>=200);
});

test('Moon Vault biases one open balcony slot without changing geometry, counts or RNG consumption',()=>{
  const hash=require('node:crypto').createHash('sha256');
  const g=game(.3),w=g.WORLD;
  let suitable=0,after=0;
  // Baseline digest from 0038e64 over 3,072 layouts. The chosen balcony
  // slot is masked by its support (only its type/width may change).
  // Every other enemy's type, position, HP and damage remain exact.
  for(const room of [1,2,3,4,5,8])for(let trial=0;trial<512;trial++) {
    let seed=47033*(trial+1)%2147483647,calls=0;
    g.generateRoom(room,null,()=>{calls++;return(seed=seed*16807%2147483647)/2147483647;});
    const options=w.enemies.map((e,i)=>({e,i,p:w.platforms.find(p=>p.type==='plat'&&
      p.y===e.y+e.h&&e.x>=p.x&&e.x+e.w<=p.x+p.w&&[192,160].includes(p.w)&&
      Math.abs(p.x+p.w/2-w.shrine.x)>120)})).filter(s=>s.p);
    const candidate=room===2?(options.find(s=>s.e.x>w.shrine.x)||options[0]):undefined;
    if(candidate) {
      suitable++;
      if(candidate.e.x>w.shrine.x)after++;
      assert.equal(candidate.e.type,'wraith');
      assert.equal(candidate.e.grounded,false);
      assert.equal(candidate.e.hp,Math.round(65*1.25));
    }
    const spawns=w.enemies.map((e,i)=>candidate?.i===i?['balcony',candidate.p.x,candidate.p.y]:
      [e.type,e.x,e.y,e.w,e.h,e.hp,e.dmg]);
    hash.update(JSON.stringify([room,trial,calls,seed,w.roomWidth,w.platforms,w.barrels,w.chandeliers,w.shrine,w.portal,spawns]));
  }
  assert.deepEqual([suitable,after],[431,313]);
  assert.equal(hash.digest('hex'),'8c66278bdf05598c59a39fb29203afe567188dfa24ca16e9e68400aa65e81144');
});
