const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('./support/game.cjs');

function duel(type = 'stalker', random = 0) {
  const g = game(random);
  const { WORLD: w, player: p } = g;
  const e = g.createEnemyObj(type, p.x + 40, w.FLOOR_Y, 1);
  w.enemies.push(e);
  return { g, w, p, e };
}

test('escaping behind a committed swing or through a wall avoids damage', () => {
  const { g, w, p, e } = duel();
  Object.assign(e, { state: 'windup', timer: 0, facing: -1 });
  p.x = e.x + 35;
  for (let i = 0; i < 18; i++) g.update(.01);
  assert.equal(p.hp, 100);
  e.x = p.x + 52;
  Object.assign(e, { state: 'windup', timer: 0, facing: -1 });
  w.platforms.push({ x: p.x + 35, y: 270, w: 8, h: 165, type: 'wall' });
  g.update(.01);
  assert.equal(p.hp, 100);
  g.executeWeaponImpact();
  assert.equal(e.hp, e.maxHp);
});

test('a missed strike can connect on the lunge but only once', () => {
  const { g, p, e } = duel();
  Object.assign(e, { x: p.x + 72, state: 'windup', timer: 0, facing: -1 });
  g.update(.01);
  assert.equal(p.hp, 100);
  for (let i = 0; i < 10; i++) {
    p.invuln = 0;
    g.update(.01);
  }
  assert.equal(p.hp, 100 - e.dmg);
});

test('boss parry prevents follow-up shockwaves and leaves the boss vulnerable', () => {
  const { g, w, p, e } = duel('boss');
  Object.assign(e, { state: 'windup', timer: 0 });
  g.input.parryPressed = true;
  for (let i = 0; i < 40; i++) g.update(.01);
  assert.equal(e.state, 'stunned');
  assert.equal(p.hp, 100);
  assert.equal(w.shockwaves.length, 0);
});

test('a committed boss swing sends one wave from the maul, never from behind the boss', () => {
  for (const face of [-1,1]) {
    const {g,w,p,e} = duel('boss');
    w.platforms = w.platforms.slice(0,3);
    Object.assign(e,{x:620,state:'windup',timer:0,facing:face});
    p.x = e.x - face*180;
    const step = () => g.update(g.Physics.STEP);
    for (let n=0; n<10; n++) step();
    assert.equal(w.shockwaves.length,0,'the head of the maul is still in the air');
    for (let n=0; n<6 && !w.shockwaves.length; n++) step();
    assert.equal(w.shockwaves.length,1);
    const wave = w.shockwaves[0];
    assert.equal(Math.sign(wave.vx),face);
    assert.ok(Math.abs(wave.x - (e.x+e.w/2+face*84)) < 4);
    for(let n=0; n<110; n++) step();
    assert.equal(p.hp,100);
    assert.equal(w.shockwaves.length,1);
  }
});

test('a late parry during the boss lunge still stops the ground wave', () => {
  const {g,w,p,e} = duel('boss');
  e.x = p.x+96;
  Object.assign(e,{state:'windup',timer:0,facing:-1});
  g.update(g.Physics.STEP);
  assert.equal(e.state,'strike');
  g.input.parryPressed=true;
  for (let n=0; n<65; n++) g.update(g.Physics.STEP);
  assert.equal(p.hp,100);
  assert.equal(e.state,'stunned');
  assert.equal(w.shockwaves.length,0);
});

test('rolling past the boss is safe, retreating along the wave still requires a jump', () => {
  for (const direction of [1,-1]) for (const distance of [46,62,76,93]) {
    const {g,w,p,e} = duel('boss');
    w.platforms=w.platforms.slice(0,3);
    Object.assign(e,{x:650,state:'windup',timer:.22,facing:-1});
    p.x=e.x+e.w/2-p.w/2-distance;
    Object.assign(g.input,{x:direction,dashPressed:true});
    for (let n=0; n<145; n++) {
      if (n===28) g.input.x=0;
      g.update(g.Physics.STEP);
    }
    assert.equal(p.hp,direction===1 ? 100 : 80);
  }
});

test('a pursuer can climb both tiers, then drop to the player', () => {
  const { g, w, p, e } = duel();
  const upper = w.platforms[4];
  p.x = upper.x + 18;
  p.y = upper.y - p.h;
  e.x = p.x - 56;
  for (let i = 0; i < 210; i++) g.updateEnemy(e, .01, p.x + p.w / 2, p.y + p.h / 2);
  assert.equal(e.y + e.h, upper.y);
  p.y = w.FLOOR_Y - p.h;
  for (let i = 0; i < 180; i++) g.updateEnemy(e, .01, p.x + p.w / 2, p.y + p.h / 2);
  assert.equal(e.y + e.h, w.FLOOR_Y);
});

test('disarmed enemies track their own object, dropped objects cannot tunnel through walls', () => {
  const { g, w, e } = duel();
  const other = { x: e.x - 50, y: w.FLOOR_Y - 5 };
  const own = { x: e.x + e.w / 2, y: w.FLOOR_Y - 5 };
  w.droppedWeapons.push(other, own);
  Object.assign(e, { disarmed: true, weapon: own });
  g.updateEnemies(.01, 110, 400);
  assert.equal(e.disarmed, false);
  assert.equal(w.droppedWeapons.length, 1);
  assert.equal(w.droppedWeapons[0], other);
  const orb = { x: 25, y: w.FLOOR_Y - 50, vx: -1800, vy: 0 };
  for (let i = 0; i < 150; i++) {
    g.stepLoose(orb, 6, .3, .02);
    assert.ok(orb.x >= 6);
  }
  assert.equal(orb.vx, 0);
  assert.equal(orb.y, w.FLOOR_Y - 6);
});

test('lightning, shockwaves and loot respect solid walls', () => {
  const { g, w, p, e } = duel('stalker', .5);
  const wall = w.platforms[3];
  p.x = wall.x - p.w;
  e.x = wall.x + wall.w;
  const other = g.createEnemyObj('stalker', wall.x - 36, w.FLOOR_Y, 1);
  w.enemies.push(other);
  g.triggerChainLightning(other, 100);
  assert.equal(e.hp, e.maxHp);
  w.shockwaves.push({ x: e.x + 1, vx: -360, life: 1 });
  w.lootOrbs.push({ x: e.x + 7, y: w.FLOOR_Y - 5, vx: 0, vy: 0, val: 20, type: 'soul' });
  for (let i = 0; i < 60; i++) g.updateProps(.01, p.x + 16, p.y + 32);
  assert.equal(p.hp, 100);
  assert.equal(p.souls, 0);
  assert.equal(w.shockwaves.length, 0);
});

test('bleeding is clock-based and temporary debris and particles are bounded', () => {
  const { g, w, e } = duel('warden', .99);
  e.bleedTimer = .5;
  for (let i = 0; i < 60; i++) g.tickWounds(e, .01);
  assert.ok(Math.abs(e.maxHp - e.hp - 1.75) < 1e-6);
  g.applyAnatomyDamage(e, 150, -100, false, 'hammer');
  g.spawnParticles(0, 0, '#fff', 3000);
  assert.ok(w.particles.length <= 340);
  assert.ok(w.corpses.length > 0);
  for (let i = 0; i < 400; i++) {
    g.updateProps(.02, 0, 0);
    g.updateEffects(.02);
  }
  assert.equal(w.particles.length + w.corpses.length + w.floatTexts.length, 0);
});

test('a platform protects from a ground shockwave that would be lethal on the floor', () => {
  const g = game();
  const { player: p, WORLD: w, update, Physics } = g;
  const ledge = w.platforms[3];
  Object.assign(p, { x:ledge.x+12, y:ledge.y-p.h, hp:1 });
  w.shockwaves.push({x:p.x+16,vx:90,life:1});
  update(Physics.STEP);
  assert.equal(p.hp, 1);
  p.y = w.FLOOR_Y-p.h;
  update(Physics.STEP);
  assert.equal(p.hp, 0);
});

test('a wraith pursues an upper ledge then commits its height; drop, jump and parry remain real counters',()=>{
  function encounter(type,dir,action,ledge=true){
    const g=game(.7),p=g.player,w=g.WORLD;
    const floor=w.FLOOR_Y, surface=floor-(ledge?84:0);
    Object.assign(p,{x:600,y:surface-p.h,grounded:true,facing:dir});
    w.platforms=w.platforms.slice(0,3);
    if(ledge) w.platforms.push({x:472,y:surface,w:256,h:22,type:'plat'});
    w.barrels=[];w.chandeliers=[];
    const e=g.createEnemyObj(type,p.x+dir*(ledge?110:100),floor,1);
    w.enemies=[e];
    const step=()=>g.update(g.Physics.STEP);
    const tap=code=>{g.fire('keydown',{code});g.fire('keyup',{code});};
    let ticks=0;
    while(e.state!=='windup' && ticks++<240) step();
    assert.equal(e.state,'windup','enemy must acquire and commit naturally');
    assert.equal(e.facing,-dir);
    const height=e.attackY, y=e.y;
    if(action==='drop')g.fire('keydown',{code:'KeyS'});
    if(action==='jump'){
      if(!ledge)for(let i=0;i<12;i++)step();
      g.fire('keydown',{code:'Space'});
    }
    if(action==='parry') {
      while(e.timer>.21)step();
      assert.ok(g.parryCue(e));
      tap('KeyK');
    }
    if(action==='roll'){
      while(e.timer>.17)step();
      tap('KeyL');
    }
    if(action==='wall') {
      // Block the committed horizontal swing, without resetting its clock.
      const x=(p.x+p.w/2+e.x+e.w/2)/2;
      w.platforms.push({x:x-4,y:surface-140,w:8,h:180,type:'wall'});
    }
    for(let i=0;i<150 && ['windup','strike'].includes(e.state);i++)step();
    assert.ok(!['windup','strike'].includes(e.state));
    assert.equal(e.attackY,height,'commitment does not track the next elevation');
    return {hp:p.hp,stunned:e.state==='stunned',connected:e.connected,ticks,height,y,finalY:e.y,pY:p.y};
  }
  for(const dir of [1,-1]){
    const ghost=encounter('wraith',dir,'stay'),warden=encounter('warden',dir,'stay');
    assert.equal(ghost.hp,85);
    assert.equal(warden.hp,76);
    assert.ok(ghost.ticks<warden.ticks,'the flying pursuer catches the upper ledge sooner');
    assert.ok(ghost.y<435-54-40);
    for(const action of ['drop','jump','parry','wall']){
      const result=encounter('wraith',dir,action);
      assert.equal(result.hp,100,action);
      assert.equal(result.stunned,action==='parry');
      assert.equal(result.connected,action==='parry');
      if(action==='drop')assert.ok(result.pY>result.finalY+60);
    }
    const roll=encounter('wraith',dir,'roll',false);
    assert.equal(roll.hp,100);
    assert.equal(roll.connected,false);
  }
});
