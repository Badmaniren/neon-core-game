const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('./support/game.cjs');

function course() {
  const g = game();
  const {player: p, WORLD: w, Physics} = g;
  w.barrels = [];
  w.platforms = w.platforms.slice(0,3);
  p.x = 700;
  g.steps = n => { for (let i=0; i<n; i++) g.update(Physics.STEP); };
  return g;
}

for (const dir of [1,-1]) {
  test('roll accelerates, transfers weight and brakes in direction ' + dir, () => {
    const g = course();
    const { player:p, input } = g;
    p.facing = dir;
    input.dashPressed = true;
    const speed = [];
    while (speed.length < 28 || p.dashTimer > 0) {
      g.steps(1);
      speed.push(p.vx*dir);
      assert.ok(speed.length < 45);
    }
    assert.ok(speed[0] < 150 && speed[6] > 650 && speed[6] < speed[8]);
    assert.ok(speed[17] > speed[22] && speed[22] > speed[26]);
    const plant = p.x;
    while (p.rollBrake > 0) {
      const before = p.vx*dir;
      g.steps(1);
      assert.ok(p.vx*dir >= 0 && p.vx*dir <= before);
      assert.ok(before-p.vx*dir < 22, 'no sudden loss of speed');
    }
    assert.equal(p.vx, 0);
    const coast = (p.x-plant)*dir;
    assert.ok(coast > 24 && coast < 32);
    assert.ok((p.x-700)*dir > 150 && (p.x-700)*dir < 160);
  });
}

test('run momentum carries into a roll, holding forward flows back into running', () => {
  const g = course();
  const {player:p, input} = g;
  input.x = 1;
  p.vx = p.moveSpeed;
  input.dashPressed = true;
  for (let n=1; n<=60; n++) {
    g.steps(1);
    assert.ok(p.vx >= p.moveSpeed);
  }
  assert.equal(p.vx, p.moveSpeed);
  assert.ok(p.x > 900);
  input.x = 0;
  const x = p.x;
  g.steps(1);
  assert.ok(p.skidTimer > 0);
  g.steps(21);
  assert.equal(p.vx, 0);
  assert.ok(p.x-x >= 20 && p.x-x < 25);
});

test('countersteering loads the front foot before changing direction', () => {
  const g = course();
  const {player:p, input} = g;
  input.dashPressed = true;
  g.steps(14);
  input.x = -1;
  for (let n=0; n<38 && p.vx>0; n++) g.steps(1);
  assert.equal(p.vx,0);
  assert.equal(p.facing,1);
  const x = p.x;
  g.steps(5);
  assert.ok(p.x<x && p.vx<0 && p.facing===-1);
});

test('a solid wall ends the roll on contact without an impulse on release', () => {
  const g=course();
  const {player:p, input, WORLD:w} = g;
  w.platforms.push({x:792,y:250,w:48,h:185,type:'wall'});
  input.dashPressed = true;
  g.steps(15);
  assert.equal(p.x,760);
  assert.equal(p.vx,0);
  assert.equal(p.dashTimer,0);
  assert.equal(p.trail.length,0);
  assert.ok(p.wallImpact>0 && p.rollBrake===0);
  input.x=-1;
  g.steps(1);
  assert.ok(p.x<760 && p.facing===-1);
  assert.equal(p.wallImpact,0);
});

test('impact load affects the recovery pose, never the next input or jump arc', () => {
  const times=[];
  for (const speed of [90,365,780]) {
    const g=course(), {player:p, input}=g;
    Object.assign(p,{grounded:false, y:p.y-.5,vy:speed});
    g.steps(1);
    assert.ok(p.grounded);
    times.push(p.landing);
    input.jumpBuffer=.16;
    input.jumpHeld=true;
    g.steps(1);
    assert.equal(p.landing,0);
    assert.equal(p.vy,-g.Physics.JUMP_SPEED);
  }
  assert.equal(times[0],0);
  assert.ok(times[1]>0 && times[2]>times[1]);
});

test('plunging onto a nearby floor cannot turn into a second swing or a stun pose', () => {
  const g=course(), {player:p,input}=g;
  Object.assign(p,{grounded:false,y:p.y-12});
  Object.assign(input,{atkPressed:true,y:1});
  g.steps(1);
  assert.ok(p.downSmash);
  g.steps(1);
  assert.ok(p.grounded && !p.downSmash && p.landing>0);
  assert.equal(p.atkTimer,0);
  assert.ok(p.atkCd>0);
  g.steps(6);
  assert.equal(p.comboStep,0);
});

test('late jump or attack follows the plant, the initial tap is never replayed', () => {
  for (const action of ['jump','attack']) {
    const g=course();
    const {player:p, input} = g;
    input.dashPressed = true;
    g.steps(23);
    if (action==='jump') Object.assign(input,{jumpBuffer:.16,jumpHeld:true});
    else input.atkPressed=true;
    g.steps(5);
    assert.ok(p.dashTimer>0 && !p.atkTimer && p.grounded);
    g.steps(1);
    assert.ok(action==='jump' ? p.vy<0 && !p.grounded : p.comboStep===1);
    assert.equal(p.rollBrake,0);
  }
});

test('gravity acts immediately after rolling off a ledge and resumes during an air dash', () => {
  const g=course(), {player:p, WORLD:w, input}=g;
  w.platforms.push({x:560,y:335,w:144,h:22,type:'plat'});
  p.y=335-p.h;
  input.dashPressed=true;
  g.steps(12);
  assert.ok(p.vy>50 && p.dashTimer>0 && !p.grounded);
  const air=course();
  Object.assign(air.player,{grounded:false,y:205,vy:200});
  air.input.dashPressed=true;
  air.steps(1);
  assert.equal(air.player.vy,0);
  air.steps(19);
  assert.ok(air.player.vy>80 && air.player.airDash);
});

test('steering back over a released grip cannot loop the same climb after its timer elapses', () => {
  for (const dir of [-1,1]) {
    const g=course(),{player:p,WORLD:w,input}=g;
    const wall={type:'wall',x:700,y:285,w:48,h:150};
    w.platforms.push(wall);
    const x=dir>0 ? wall.x-p.w : wall.x+wall.w;
    Object.assign(p,{x,y:wall.y-15,grounded:false,vy:50});
    input.x=dir;
    g.steps(1);
    assert.ok(p.ledgeGrab);
    input.x=-dir;
    input.jumpBuffer=.16;
    g.steps(45);
    input.x=dir;
    assert.ok(p.releasedGrip && p.grabCooldown<=0);
    for (let n=0;n<210 && !p.grounded;n++) {
      g.steps(1);
      assert.equal(p.ledgeGrab,null,'must fall past the same handhold');
    }
    assert.ok(p.grounded);
    assert.equal(p.releasedGrip,null);
    assert.equal(p.y+p.h,w.FLOOR_Y);
    input.jumpHeld=true;
    input.jumpBuffer=.16;
    for (let n=0;n<80 && !p.ledgeGrab;n++) g.steps(1);
    assert.equal(p.ledgeGrab?.dir,dir,'a fresh jump can catch it again');
  }
});
