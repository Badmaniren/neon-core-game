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

test('short ground turns keep the leading foot facing along the current motion', () => {
  for (const speed of [85,140,205,310]) for (const dir of [-1,1]) {
    const g=course(), {player:p, input}=g;
    p.vx=speed*dir;
    p.facing=dir;
    input.x=-dir;
    for(let n=0;n<34;n++) {
      g.steps(1);
      assert.ok(p.facing*p.vx>=0, 'sliding backwards at '+speed);
    }
    assert.equal(p.vx,-dir*p.moveSpeed);
  }
});

test('ground launch and mid-air corrections remain responsive without changing jump height', () => {
  const g=course(), {player:p,input,WORLD:w}=g;
  input.x=1;
  g.steps(19);
  assert.equal(p.vx,p.moveSpeed);
  input.jumpBuffer=.16;
  input.jumpHeld=true;
  g.steps(1);
  const x=p.x;
  input.x=-1;
  let height=0;
  for (let n=1;n<=100;n++) {
    g.steps(1);
    assert.ok(p.x-x<29,'countersteering should take less than one body width');
    if (n===24) assert.ok(p.vx<0);
    height=Math.max(height,w.FLOOR_Y-p.h-p.y);
  }
  assert.ok(p.grounded && height>110 && height<112);
});

test('last-moment defensive taps survive cooldown, older taps and pauses never replay', () => {
  for (const action of ['dash','parry']) for (const delay of [.05,.15,'pause','hurt']) {
    const g=course(), {player:p,input}=g;
    p[action+'Cd']=typeof delay==='number' ? delay : .05;
    input[action+'Pressed']=true;
    g.steps(1);
    if (delay==='pause') { g.pauseGame(true); g.pauseGame(false); }
    if (delay==='hurt') g.hurtPlayer(1,0);
    g.steps(21);
    const fired=action==='dash'?p.dashTimer>0:p.parryWindow>0;
    assert.equal(fired,delay===.05,action+' '+delay);
  }
});

test('a buffered guard flows from a late roll input but never activates twice', () => {
  const g=course(), {player:p,input}=g;
  input.dashPressed=true;
  g.steps(23);
  input.parryPressed=true;
  g.steps(5);
  assert.equal(p.parryWindow,0);
  g.steps(1);
  assert.ok(p.parryWindow>0 && p.dashTimer===0);
  g.steps(89);
  assert.ok(p.parryWindow<=0 && p.parryCd<=0);
});

test('one simultaneous defensive chord cannot consume both abilities as a cooldown expires', () => {
  const g=course(), {player:p,input}=g;
  p.dashCd=.04;
  input.parryPressed=input.dashPressed=true;
  g.steps(11);
  assert.ok(p.parryWindow>0 && p.dashTimer===0 && p.dashCd<=0);
});

test('leaning on a wall cannot alternate contact, replay impact or gain speed', () => {
  for (const dir of [-1,1]) {
    const g=course(), {player:p,input,WORLD:w}=g;
    const wall={type:'wall',x:700,y:285,w:48,h:150};
    w.platforms.push(wall);
    const expected=dir===1 ? wall.x-p.w : wall.x+wall.w;
    p.x=expected-dir;
    p.vx=p.moveSpeed*dir;
    input.x=dir;
    for(let n=0;n<240;n++) {
      g.steps(1);
      assert.equal(p.x,expected);
      assert.equal(p.vx,0);
      assert.equal(p.wallDir,dir);
      if(n>18) assert.equal(p.wallImpact,0);
    }
    input.x=-dir;
    g.steps(1);
    assert.ok((p.x-expected)*dir<0);
  }
});

test('dodge feedback ends on the exact tick damage returns, including a wall stop', () => {
  for (const action of ['roll','air','wall','recovery']) {
    const g=course(), {player:p,input,WORLD:w}=g;
    if (action==='wall') w.platforms.push({type:'wall',x:755,y:290,w:48,h:145});
    if (action==='air') Object.assign(p,{y:262,grounded:false});
    if (action==='recovery') p.knockdown=true;
    input.dashPressed=true;
    for(let n=0;n<48;n++) {
      g.steps(1);
      g.updateHUD();
      const shown=g.document.getElementById('btn-dash').classList.contains('evading');
      assert.equal(shown,p.invuln>0);
      if (shown) {
        g.hurtPlayer(10,0);
        assert.equal(p.hp,100);
      } else {
        g.hurtPlayer(10,0);
        assert.equal(p.hp,90);
        break;
      }
    }
    assert.equal(p.hp,90);
  }
});

test('running contact bends into the next stride without locking speed, jump or reversal',()=>{
  for (const dir of [-1,1]) for (const action of ['run','jump','turn','roll','swing']) {
    const {player:p,input,steps}=course();
    Object.assign(p,{grounded:false,y:p.y-2,vy:560,vx:dir*310,facing:dir});
    input.x=dir;
    steps(1);
    assert.ok(p.grounded && p.runLanding);
    assert.equal(p.stepPhase,0);
    if (action==='jump') { input.jumpBuffer=.16; input.jumpHeld=true; }
    if (action==='turn') input.x=-dir;
    if (action==='roll') input.dashPressed=true;
    if (action==='swing') input.atkPressed=true;
    steps(1);
    if (action==='run') {
      assert.ok(p.runLanding && p.stepPhase>0);
      assert.equal(p.vx,dir*310);
      steps(11);
      assert.ok(p.stepPhase>=Math.PI*2/3);
    }
    assert.equal(p.runLanding,false,action);
    if (action==='jump') assert.ok(!p.grounded && p.vy<0);
    if (action==='turn') assert.ok(p.skidTimer>0);
    if (action==='roll') assert.ok(p.dashTimer>0);
    if (action==='swing') assert.ok(p.atkTimer>0);
  }
});

test('the camera follows ground travel without springing back after a stop, swing or roll',()=>{
  for (const dir of [-1,1]) for (const move of ['run','attack','roll']) {
    const g=course(),{player:p,cam,input,steps}=g;
    p.x=1280;
    p.facing=dir;
    cam.x=g.cameraX();
    if (move==='run') {input.x=dir;steps(120);input.x=0;}
    if (move==='attack') input.atkPressed=true;
    if (move==='roll') input.dashPressed=true;
    let back=0,previous=cam.x;
    for(let i=0;i<120;i++){
      steps(1);
      back+=Math.max(0,(previous-cam.x)*dir);
      previous=cam.x;
    }
    assert.ok(back<.5,move+' bounced '+back+' px');
    assert.ok(Math.abs(g.cameraX()-cam.x)<.5);
  }
});

test('an ordinary jump keeps the horizon steady while a jump from a ledge reveals the next tier',()=>{
  for(const height of [0,100,200]) {
    const {player:p,input,cam,steps,WORLD:w}=course();
    p.y-=height;
    if(height)w.platforms.push({x:p.x-30,y:w.FLOOR_Y-height,w:160,h:20,type:'plat'});
    steps(90);
    const start=cam.y;
    input.jumpBuffer=.16;
    input.jumpHeld=true;
    let rise=0;
    for(let i=0;i<110;i++) {
      steps(1);
      rise=Math.max(rise,start-cam.y);
      assert.ok(p.y-cam.y>=16 && p.y+p.h-cam.y<=350);
    }
    if(!height) assert.ok(rise<.5,'flat jump drift '+rise);
    else assert.ok(rise>50,'follow rising platforms');
  }
});
