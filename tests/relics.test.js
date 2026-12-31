const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('./support/game.cjs');

function setup(...items) {
  const g=game(.89);
  const {player:p, WORLD:w, Relics:r, RelicCombat:c, Physics:{STEP:dt}}=g;
  w.platforms=w.platforms.slice(0,3);
  w.chandeliers=[];
  w.barrels=[];
  p.x=600;
  const take=id=>r.byId.get(id).apply(p);
  items.forEach(take);
  const enemy=(dx,hp=500,kind='stalker')=>{
    const e=g.createEnemyObj(kind, p.x+dx, w.FLOOR_Y, 1, hp);
    w.enemies.push(e);
    return e;
  };
  const steps=(n,method=g.update)=>{ for(let i=0;i<n;i++) method(dt); };
  return {g,p,w,r,c,dt,take,enemy,steps};
}

test('all pairs preview the same links in either acquisition order and each link is obtainable', () => {
  const {g,p,r,take}=setup();
  const seen=new Set();
  for (const a of r.pool) for (const b of r.pool) {
    if (a===b) continue;
    Object.assign(p,g.newRun());
    g.enterRoom(1);
    take(a.id);
    const changes=r.preview(p,b);
    assert.deepEqual(p.relics.length,1);
    assert.equal(Object.keys(p.links).length,0);
    const expected=r.links.filter(l=>l.a===a.id && l.b===b.id || l.a===b.id && l.b===a.id);
    assert.deepEqual(Array.from(changes.gained),Array.from(expected));
    take(b.id);
    assert.deepEqual(Object.keys(p.links),Array.from(expected,l=>l.id));
    for (const id of Object.keys(p.links)) seen.add(id);
  }
  assert.equal(seen.size,13);
  assert.equal(seen.size,r.links.length);
});

test('500 offers have three usable choices and expose a new link where possible', () => {
  let seed=33;
  const rng=()=> (seed=seed*16807%2147483647)/2147483647;
  const {p,r}=setup();
  for (let n=0;n<500;n++) {
    const cards=r.offer(p,rng);
    assert.equal(new Set(cards).size,3);
    if (!n) assert.equal(cards.filter(r=>r.weapon).length,1);
    const unlock=choice=>choice.available(p) && r.preview(p,choice).gained.length;
    if (r.pool.some(unlock)) assert.ok(cards.some(unlock));
    assert.ok(cards.every(card=>card.available(p)));
    cards[Math.floor(rng()*3)].apply(p);
  }
  assert.equal(p.relics.length,500);
  assert.ok(p.dmg<=28+500*14,'stacking is linear even in an endless run');
  assert.ok(p.critChance<=1 && p.vampOnKill<=24);
});

test('a weapon replacement retires only incompatible links and the queued swing', () => {
  const {g,p,r,take}=setup('bell','cleaver','aegis','poise','spur');
  g.startAttackSwing();
  const cd=p.atkCd;
  const change=r.preview(p,r.byId.get('daggers'));
  assert.equal(change.gained[0].id,'cinder');
  assert.equal(change.lost[0].id,'chord');
  take('daggers');
  assert.ok(!p.links.chord && p.links.cinder && p.links.bastion);
  assert.equal(p.dmg,37);
  assert.equal(p.rangeBonus,0);
  assert.equal(p.atkTimer+p.comboStep,0);
  assert.equal(p.atkCd,cd);
  assert.equal(p.critChance,.30);
  take('hammer');
  assert.equal(p.atkSpeedMult,1.18);
  assert.equal(p.critChance,.30);
  assert.equal(p.dmg,51);
  assert.equal(take('bell'),false);
});

test('only a complete roll charges a single impact, timing out after 1.4 s', () => {
  for (const action of ['wall','air','roll','timeout']) {
    const {g,p,w,enemy,steps}=setup('spur');
    if (action==='wall') w.platforms.push({type:'wall',x:681,y:285,w:48,h:150});
    if (action==='air') Object.assign(p,{y:230,grounded:false});
    g.input.dashPressed=true;
    steps(action==='timeout'?206:29);
    if (action!=='roll') {
      assert.equal(p.igniteWindow,0);
      continue;
    }
    assert.ok(p.igniteWindow>1.39);
    p.comboStep=1;
    g.executeWeaponImpact();
    assert.ok(p.igniteWindow>0,'missing does not spend the charge');
    const target=enemy(44);
    const second=enemy(54);
    g.executeWeaponImpact();
    assert.ok(target.burning && !second.burning);
    assert.equal(p.igniteWindow,0);
  }
});

test('an empowered cleave starts at the nearest contact and only chains once per swing', () => {
  for (const dir of [-1,1]) {
    const {g,p,w,enemy,c}=setup('spur','shock','bell');
    const outer=enemy(200*dir), middle=enemy(78*dir), nearest=enemy(35*dir);
    p.facing=dir;
    p.comboStep=3;
    c.rolled();
    g.executeWeaponImpact();
    const direct=Math.round(p.dmg*1.5*1.65), arc=Math.round(direct*.65);
    assert.ok(!middle.burning && nearest.burning);
    assert.equal(w.echoes.length,1);
    assert.equal(w.echoes[0].x,nearest.x+nearest.w/2);
    assert.equal(nearest.hp,500-direct);
    assert.equal(middle.hp,500-direct-arc);
    assert.equal(outer.hp,500-arc);
    assert.equal(w.enemies[0],outer,'query must preserve actor order');
  }
});

test('daggers double all three burn ticks and the burn expires', () => {
  for(const armed of [false,true]) {
    const {c,p,enemy,steps}=setup('spur',...(armed?['daggers']:[]));
    const e=enemy(40);
    c.rolled();
    c.melee(e,true,1);
    const one=Math.round(p.dmg*.32)*(armed?2:1);
    for (let k=1;k<=3;k++) {
      steps(48,dt=>c.condition(e,dt));
      assert.equal(e.hp,500-k*one);
    }
    assert.equal(e.burning,null);
  }
});

test('frost slows pursuit and extends future windups, thawing does not cut the cue', () => {
  const {g,p,c,enemy,steps}=setup('frost');
  const e=enemy(220);
  c.melee(e,true,2);
  const step=dt=>g.updateEnemy(e,dt,p.x+16,p.y+32);
  steps(20,step);
  assert.equal(Math.abs(e.vx),77.5);
  Object.assign(e,{x:p.x+35,atkCooldown:0});
  steps(1,step);
  assert.equal(e.state,'windup');
  assert.ok(Math.abs(e.atkDuration-.6)<.001);
  e.chilled=.001;
  steps(1,dt=>c.condition(e,dt));
  steps(1,step);
  assert.ok(e.timer>.58 && e.chilled===0);
});

test('steam consumes both conditions in either order, respecting cover and idempotent death', () => {
  for (const first of ['ice','fire']) {
    const {p,c,w,enemy}=setup('spur','frost','vamp');
    p.hp=10;
    const e=enemy(46), other=enemy(81,6), behind=enemy(143);
    w.platforms.push({type:'wall',x:p.x+122,y:285,h:150,w:10});
    if(first==='ice') c.chill(e);
    c.rolled();
    c.melee(e,true,1);
    if(first==='fire') c.chill(e);
    assert.equal(e.hp,500-Math.round(p.dmg*1.45));
    assert.equal(e.burning,null);
    assert.equal(e.chilled,0);
    assert.equal(behind.hp,500);
    assert.equal(other.hp,0);
    assert.equal(p.souls,12);
    assert.equal(p.hp,18);
    assert.equal(w.relicFx.filter(v=>v.kind==='steam').length,1);
  }
});

test('an echo hits once at the recorded point, shatters frost and uses the equipped cleaver reach', () => {
  for (const extended of [false,true]) {
    const {p,w,c,steps,enemy,take}=setup('bell','frost');
    if (extended) take('cleaver');
    const target=enemy(38), second=enemy(94), far=enemy(193);
    c.chill(second);
    c.melee(target,true,3);
    c.melee(second,false,3);
    assert.equal(w.echoes.length,1);
    const damage=w.echoes[0].damage;
    target.x+=350;
    p.x+=400;
    steps(45,c.tick);
    assert.equal(second.hp,500);
    steps(100,c.tick);
    assert.equal(second.hp,500-damage*2);
    assert.equal(second.chilled,0);
    assert.equal(far.hp,extended ? 500-damage : 500);
    assert.equal(target.hp,500);
    assert.equal(w.echoes.length+w.relicFx.length,0);
  }
});

test('a lightning arc carries frost to both ends but not through a column', () => {
  const {g,p,w,enemy}=setup('shock','frost');
  const source=enemy(32), near=enemy(66), behind=enemy(166);
  w.platforms.push({type:'wall',x:p.x+105,y:285,w:48,h:150});
  g.triggerChainLightning(source,18);
  assert.equal(source.chilled,3);
  assert.equal(near.chilled,3);
  assert.equal(near.hp,482);
  assert.equal(behind.chilled,0);
  assert.equal(behind.hp,500);
});

test('a real down strike needs 60 px of descent, with separate fire, echo and fissure triggers', () => {
  for (const height of [59,60,111]) {
    const {g,p,w,steps,enemy}=setup('star','hammer','bell','spur');
    const target=enemy(72);
    const outer=enemy(182);
    p.y-=height;
    p.grounded=false;
    g.input.atkPressed=true;
    g.input.y=1;
    for (let j=0;j<35 && !p.grounded;j++) steps(1);
    const heavy=height>=60;
    assert.equal(p.downSmash,false);
    assert.equal(p.plungeStart,0);
    assert.equal(!!target.burning,heavy);
    assert.equal(w.echoes.length,heavy?1:0);
    assert.equal(w.fissures.length,heavy?2:0);
    assert.equal(outer.hp<500,heavy);
    assert.equal(target.hp,500-Math.round(p.dmg*(heavy?2.65:1.65)));
  }
});

test('two fissures share their hit set and end at a ledge or a solid obstacle', () => {
  const {w,c,steps,enemy,p}=setup('star','hammer');
  p.plungeStart=w.FLOOR_Y-100;
  const here=enemy(0), far=enemy(175);
  w.platforms.push({type:'wall',x:p.x+75,y:285,w:48,h:150});
  c.plunge(w.FLOOR_Y);
  const before=here.hp;
  const wave=w.fissures[0].damage;
  steps(120,c.tick);
  assert.equal(here.hp,before-wave);
  assert.equal(far.hp,500);
  assert.equal(w.fissures.length,0);
  const y=w.FLOOR_Y-100;
  p.y=y-p.h;
  w.platforms.push({type:'plat',x:p.x-24,y,w:80,h:22});
  p.plungeStart=y-80;
  c.plunge(y);
  steps(22,c.tick);
  assert.equal(w.fissures.length,0);
});

test('a parry creates a ward and a hunting wisp, absorbed damage never causes knockdown', () => {
  const {g,p,w,steps,enemy,take,c}=setup('aegis','lantern');
  const e=enemy(42);
  Object.assign(e,{state:'windup',timer:0});
  g.input.parryPressed=true;
  steps(1);
  assert.equal(w.wisps.length,1);
  assert.equal(p.ward,14);
  g.hurtPlayer(10,280,true);
  assert.equal(p.ward,4);
  assert.equal(p.hp,100);
  assert.ok(!p.knockdown && p.invuln>0);
  p.invuln=0;
  g.hurtPlayer(20,180);
  assert.equal(p.ward,0);
  assert.equal(p.hp,84);
  take('poise');
  c.parry(e);
  c.parry(e);
  assert.equal(p.ward,26);
  assert.equal(w.wisps.length,3);
});

test('only excess healing fills the ward and both are capped', () => {
  const {g,p,enemy,c}=setup('aegis','vamp');
  p.hp=95;
  const e=enemy(55,2);
  g.applyAnatomyDamage(e,10,0,false,'daggers');
  assert.equal(p.hp,100);
  assert.equal(p.ward,3);
  g.finishEnemy(e,0,'daggers');
  assert.equal(p.ward,3);
  c.heal(100);
  assert.equal(p.hp,100);
  assert.equal(p.ward,14);
});

test('a wisp and its secondary arc kill exactly once, heal, and cannot spawn further wisps', () => {
  const {p,w,g,c,steps,enemy}=setup('lantern','shock','vamp');
  p.hp=10;
  const dead=enemy(40,1), a=enemy(109,1), b=enemy(184,1);
  g.applyAnatomyDamage(dead,10,0,false,'greatsword');
  assert.equal(w.wisps.length,1);
  steps(35,c.tick);
  assert.ok(a.hp+b.hp>0);
  steps(100,c.tick);
  assert.ok(a.deathHandled && b.deathHandled);
  assert.equal(w.wisps.length,0);
  assert.equal(p.souls,36);
  assert.equal(p.hp,38);
});

test('steam from a wisp arc cannot summon replacement wisps, even at the cap', () => {
  const {p,w,c,enemy,dt}=setup('lantern','shock','frost','spur','aegis');
  const target=enemy(28), arc=enemy(98,45);
  c.rolled();
  c.melee(arc,true,1);
  for (let i=0;i<3;i++) c.parry(target);
  const [a,b,last]=w.wisps;
  last.wait=0;
  c.tick(dt);
  assert.equal(arc.hp,0);
  assert.equal(p.souls,12);
  assert.equal(w.wisps.length,2);
  assert.equal(w.wisps[0],a);
  assert.equal(w.wisps[1],b);
});

test('unreachable targets stay safe until wisps and echoes expire', () => {
  const {p,w,c,g,steps,enemy}=setup('lantern','bell','shock');
  const e=enemy(32,1), other=enemy(120);
  w.platforms.push({type:'wall',x:p.x+72,y:285,w:45,h:150});
  g.applyAnatomyDamage(e,5,0,false,'daggers');
  c.melee(e,true,3);
  assert.equal(w.wisps.length+w.echoes.length,2);
  steps(650,c.tick);
  assert.equal(other.hp,500);
  assert.equal(w.wisps.length+w.echoes.length,0);
});

test('a fatal burn skips the enemy attack, rewards once and cleans up the dead actor', () => {
  const {p,w,c,g,enemy,dt}=setup('spur','vamp');
  const e=enemy(40,3);
  p.hp=50;
  c.rolled();
  c.melee(e,true,1);
  Object.assign(e,{state:'windup',timer:0});
  e.burning.next=dt;
  g.update(dt);
  assert.equal(p.hp,58);
  assert.equal(p.souls,12);
  assert.equal(w.enemies.length,0);
  g.finishEnemy(e,0,'hammer');
  assert.equal(p.hp,58);
  assert.equal(p.souls,12);
});

test('transient relic powers never cross a door and death clears the whole build', () => {
  const {g,p,w,c,enemy}=setup('lantern','bell','star','aegis','hammer','spur','frost');
  const e=enemy(42);
  c.parry(e);
  c.rolled();
  p.plungeStart=260;
  c.plunge(w.FLOOR_Y);
  const arrays=['wisps','echoes','fissures','relicFx'];
  for (const key of arrays) assert.ok(w[key].length>0,key);
  assert.ok(p.ward>0 && p.igniteWindow>0);
  g.enterRoom(2);
  for (const key of arrays) assert.equal(w[key].length,0,key);
  assert.equal(p.ward+p.igniteWindow,0);
  assert.equal(p.relics.length,7);
  assert.ok(p.links.rift && p.links.watch && p.links.steam);
  g.hurtPlayer(500,0);
  g.loop(16);
  g.restore();
  assert.equal(p.relics.length,0);
  assert.equal(Object.keys(p.links).length+Object.keys(p.ranks).length,0);
});

function offerWith(g,id) {
  const {Relics:r,player:p}=g;
  // Try deterministic rolls against the unmodified offer algorithm.
  for (let i=0;i<100;i++) {
    g.random=(i+.5)/100;
    if (r.offer(p).some(card=>card.id===id)) break;
  }
  g.openRelicModal();
  const cards=g.document.getElementById('cards-container').children;
  const index=cards.findIndex(card=>card.dataset.relic===id);
  assert.ok(index>=0,'missing card '+id);
  const card=cards[index];
  const choose=()=>{
    g.fire('keydown',{code:'Digit'+(index+1),key:String(index+1)});
    assert.equal(g.WORLD.shrine.used,true);
    const count=p.ranks[id];
    card.click();
    assert.equal(p.ranks[id],count);
  };
  return {card,cards,choose};
}

test('all twelve altar choices and thirteen links apply through the actual cards, in both orders', () => {
  const {g,r,p}=setup();
  const ids=['daggers','hammer','cleaver','shock','vamp','poise','spur','frost','bell','star','aegis','lantern'];
  assert.deepEqual(Array.from(r.pool,r=>r.id),ids);
  for (const id of ids) {
    Object.assign(p,g.newRun());
    g.enterRoom(1);
    offerWith(g,id).choose();
    assert.equal(p.ranks[id],1);
    assert.ok(r.active(p,id));
  }
  for (const link of r.links) for (const [a,b] of [[link.a,link.b],[link.b,link.a]]) {
    Object.assign(p,g.newRun());
    g.enterRoom(1);
    offerWith(g,a).choose();
    g.enterRoom(2);
    const {card,choose}=offerWith(g,b);
    assert.ok(card.classList.contains('linked') && card.innerHTML.includes(link.name));
    choose();
    assert.deepEqual(Object.keys(p.links),[link.id]);
    assert.equal(g.document.getElementById('unlock-title').textContent,link.name);
  }
});

test('the card and guide show the actual critical chance and healing even at the last rank', () => {
  const {g,p,take}=setup('daggers','daggers','daggers','daggers','daggers','vamp','vamp');
  const el=id=>g.document.getElementById(id);
  const preview=(id,text,rank)=>{
    const {card,choose}=offerWith(g,id);
    assert.ok(card.innerHTML.includes(text),card.innerHTML);
    assert.ok(card.innerHTML.includes(rank));
    el('altar-book').click();
    el('book-items').click();
    assert.ok(el('book-content').innerHTML.includes(text));
    assert.ok(el('book-content').innerHTML.includes(rank));
    el('book-back').click();
    choose();
  };
  preview('daggers','90% → 100%','×5 → ×6');
  assert.equal(p.critChance,1);
  assert.equal(take('daggers'),false);
  g.enterRoom(2);
  preview('vamp','16 → 24','×2 → ×3');
  assert.equal(p.vampOnKill,24);
  assert.equal(take('vamp'),false);
  take('hammer');
  g.enterRoom(4);
  preview('daggers','Шанс крита уже 100%','×6 → ×7');
  assert.equal(p.critChance,1);
  g.pauseGame(true);
  el('pause-book').click();
  el('book-items').click();
  const content=el('book-content').innerHTML;
  assert.ok(content.includes('24 здоровья'));
  assert.ok(!content.includes('data-offer='));
});

test('the book groups repeated offers together and warns about exactly the displaced link', () => {
  const {g,p}=setup('daggers','bell','cleaver','spur','poise','aegis');
  const el=id=>g.document.getElementById(id);
  const {cards,choose}=offerWith(g,'daggers');
  el('altar-book').click();
  el('book-links').click();
  const pairs=el('book-content').innerHTML;
  const chord=pairs.match(/data-link="chord".*?<\/article>/)[0];
  const bastion=pairs.match(/data-link="bastion".*?<\/article>/)[0];
  assert.ok(chord.includes('Клинки Ворона'));
  assert.ok(!bastion.includes('Клинки Ворона'));
  el('book-items').click();
  const items=el('book-content').innerHTML;
  assert.deepEqual(Array.from(items.matchAll(/data-offer="(\w+)"/g),m=>m[1]),cards.map(c=>c.dataset.relic));
  assert.equal((items.match(/class="item/g)||[]).length,12);
  assert.equal(el('book-count').textContent,'6 / 12');
  el('book-back').click();
  choose();
  assert.ok(p.links.cinder && !p.links.chord && p.links.bastion);
});

test('replacing a weapon leaves a pending echo intact but changes the next impact', () => {
  const {p,w,c,steps,enemy,take}=setup('bell','cleaver','spur');
  const first=enemy(35), other=enemy(181);
  c.melee(first,true,3);
  const before=Math.round(p.dmg*.96);
  take('daggers');
  assert.ok(p.links.cinder && !p.links.chord);
  c.melee(first,true,3);
  assert.deepEqual(Array.from(w.echoes,e=>e.radius),[175,110]);
  steps(48,c.tick);
  assert.equal(other.hp,500-before);
  assert.equal(first.hp,500-2*before);
  assert.equal(w.echoes.length,0);
});

test('all weapon swaps preview only the link that changes and retain passive bonuses', () => {
  const {p,r,take,g}=setup('spur','star','bell','poise','aegis');
  const weaponLinks={daggers:'cinder',hammer:'rift',cleaver:'chord'};
  let previous,damage=28;
  for (const id of ['daggers','hammer','cleaver','hammer','daggers','cleaver','cleaver']) {
    const expected=weaponLinks[id];
    const change=r.preview(p,r.byId.get(id));
    assert.deepEqual(Array.from(change.gained,l=>l.id),previous===expected?[]:[expected]);
    assert.deepEqual(Array.from(change.lost,l=>l.id),previous && previous!==expected?[previous]:[]);
    take(id);
    damage+=id==='hammer'?14:id==='cleaver'?9:0;
    assert.equal(p.dmg,damage);
    assert.deepEqual(Object.keys(p.links).sort(),['bastion','meteor','toll',expected].sort());
    previous=expected;
  }
  g.enterRoom(2);
  assert.equal(p.critChance,.45);
  assert.equal(p.maxHp,135);
  assert.equal(p.dmg,damage);
  assert.equal(p.rangeBonus,18);
});

test('parry, meteor, echo, steam, fissures and wisps in a crowd settle without duplicate rewards', () => {
  const {w,g,p,c,enemy,steps,dt}=setup('shock','vamp','poise','spur','frost','bell','star','aegis','lantern','hammer');
  const targets=Array.from({length:24},(_,i)=>enemy((i-12)*14,120));
  p.hp=1;
  p.plungeStart=w.FLOOR_Y-80;
  for (const e of targets) c.chill(e);
  c.parry(targets[0]);
  c.plunge(w.FLOOR_Y);
  assert.ok(w.relicFx.some(f=>f.kind==='steam'));
  assert.ok(w.fissures.length===2 && w.echoes.length===1 && w.wisps.length===3);
  assert.ok(w.relicFx.length<=32);
  steps(750,()=>{
    c.tick(dt);
    for (const e of targets) if (e.hp>0) c.condition(e,dt);
    assert.ok(w.wisps.length<=3 && w.relicFx.length<=32);
  });
  assert.ok(targets.every(e=>e.deathHandled));
  for (const e of targets) g.finishEnemy(e,0,'hammer');
  assert.equal(p.souls,12*targets.length);
  assert.equal(p.hp,p.maxHp);
  assert.equal(p.ward,26);
  assert.equal(w.wisps.length+w.relicFx.length+w.echoes.length+w.fissures.length,0);
});

test('memory substitutes just one passive draw in an empty build, never a weapon',()=>{
  const {g,p,r}=setup();
  for (const marked of r.pool.filter(r=>!r.weapon)) {
    const cards=r.offer(p,()=>.95,marked.id);
    assert.equal(new Set(cards).size,3);
    assert.equal(cards.filter(r=>r.weapon).length,1);
    assert.ok(cards.includes(marked));
    assert.ok(cards.every(card=>card.available(p)));
  }
  const baseline=Array.from(r.offer(p,()=>.95),r=>r.id);
  for (const id of ['daggers','unknown',null]) {
    assert.deepEqual(Array.from(r.offer(p,()=>.95,id),r=>r.id),baseline);
  }
  r.byId.get('daggers').apply(p);
  assert.deepEqual(Array.from(r.offer(p,()=>.95,'aegis'),r=>r.id),
    Array.from(r.offer(p,()=>.95),r=>r.id));
});

test('one fixed pincer encounter makes ward and ignition reward distinct reactions',()=>{
  function encounter(relic,roll) {
    const g=game(.7),p=g.player,w=g.WORLD;
    Object.assign(p,{x:600,y:w.FLOOR_Y-p.h,grounded:true,facing:1});
    w.platforms=w.platforms.slice(0,3);
    w.barrels=[]; w.chandeliers=[];
    if (relic) g.Relics.byId.get(relic).apply(p);
    const front=g.createEnemyObj('warden',p.x+45,w.FLOOR_Y,1);
    const rear=g.createEnemyObj('stalker',p.x-48,w.FLOOR_Y,1);
    Object.assign(front,{state:'windup',timer:.04,atkDuration:.55,facing:-1});
    Object.assign(rear,{state:'windup',timer:.56,atkDuration:.42,facing:1});
    w.enemies=[front,rear];
    const tap=code=>{g.fire('keydown',{code});g.fire('keyup',{code});};
    let primed=0,ward=0;
    tap(roll?'KeyL':'KeyK');
    for(let i=0;i<95;i++) {
      g.update(g.Physics.STEP);
      ward=Math.max(ward,p.ward);
      primed=Math.max(primed,p.igniteWindow);
      if (roll && i===28) g.fire('keydown',{code:'KeyA'});
      if (roll && i===45) {g.fire('keyup',{code:'KeyA'});tap('KeyJ');}
    }
    return {hp:p.hp,ward,remaining:p.ward,primed,burn:!!front.burning,
      stunned:front.state==='stunned',frontHp:front.hp,baseHp:front.maxHp};
  }
  const plain=encounter(null,false),guard=encounter('aegis',false);
  assert.ok(plain.stunned && guard.stunned);
  assert.deepEqual([plain.hp,guard.hp,guard.ward,guard.remaining],[85,99,14,0]);
  assert.equal(plain.frontHp,guard.frontHp);
  const evade=encounter(null,true),fire=encounter('spur',true);
  assert.equal(evade.hp,100);
  assert.equal(fire.hp,100);
  assert.equal(fire.frontHp,evade.frontHp);
  assert.ok(fire.primed>1.3 && fire.burn && !evade.burn);
});
