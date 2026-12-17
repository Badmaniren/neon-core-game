const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const game = require('./support/game.cjs');

test('the last boss wave cannot kill the player after the arena is clear', () => {
  for (const cause of ['direct','bleeding','burn']) {
    const g = game(.7);
    g.enterRoom(3);
    const {WORLD:w, player:p, Physics:{STEP:dt}}=g;
    const boss=w.enemies[0];
    Object.assign(boss,{x:710,state:'windup',timer:0,facing:-1});
    Object.assign(p,{x:484,hp:1});
    for (let i=0;i<20 && !w.shockwaves.length;i++) g.update(dt);
    assert.equal(w.shockwaves.length,1,'fixture really launches a hostile wave');
    boss.hp=.01;
    if (cause==='direct') g.applyAnatomyDamage(boss,10,20,false,'daggers');
    if (cause==='bleeding') boss.bleedTimer=.35;
    if (cause==='burn') boss.burning={remaining:2,next:dt,damage:1};
    for (let i=0;i<160;i++) g.update(dt);
    assert.equal(w.enemies.length,0);
    assert.equal(p.souls,120);
    assert.equal(p.hp,1,cause+' left a hostile wave after the killing blow');
    assert.equal(w.shockwaves.length,0);
    p.x=w.portal.x;
    g.input.usePressed=true;
    g.update(dt);
    g.loop(2000);
    assert.equal(w.roomIndex,4);
    assert.equal(p.souls,120);
  }
});

test('old events cannot replace a pending passage with a death', () => {
  const g=game();
  const {player:p,WORLD:w,input}=g;
  p.x=w.portal.x;
  input.usePressed=true;
  g.update(g.Physics.STEP);
  g.hurtPlayer(500,0);
  g.loop(16);
  assert.equal(w.roomIndex,2);
  assert.equal(p.hp,100);
});

test('altar is single-use, non-reentrant and keeps its offer across background and book', () => {
  const g=game(.03);
  const {document:d,player:p}=g;
  const cards=d.getElementById('cards-container');
  g.openRelicModal();
  const first=cards.children[0];
  d.getElementById('altar-book').click();
  d.hidden=true;
  d.fire('visibilitychange');
  g.openRelicModal();
  assert.equal(cards.children[0],first);
  first.click();
  g.fire('keydown',{code:'Digit1',key:'1'});
  assert.equal(p.relics.length,0);
  d.hidden=false;
  d.fire('visibilitychange');
  g.fire('keydown',{code:'Escape'});
  first.click();
  assert.equal(p.relics.length,1);
  g.openRelicModal();
  assert.equal(d.getElementById('relic-modal').style.display,'none');
  g.fire('keydown',{code:'KeyD'});
  assert.equal(g.input.x,1);
});

test('the first frame after a suspended altar cannot replay the last 100 ms of combat', () => {
  const g=game();
  const now=()=>vm.runInContext('simulationTime',g);
  g.loop(16);
  const before=now();
  g.openRelicModal();
  g.performance.now=()=>90000;
  g.document.getElementById('cards-container').children[0].click();
  g.loop(90004);
  assert.ok(now()-before<.009);
  g.loop(90021);
  assert.ok(now()>before);
});

test('Capacitor pause alone freezes combat and releases every input until manual resume',()=>{
  const g=game(.5);
  const {player:p,document:d,input}=g;
  g.fire('keydown',{code:'KeyD'});
  d.getElementById('btn-jmp').fire('pointerdown',{button:0,pointerId:7});
  g.loop(20);
  assert.ok(p.vy<0 && input.jumpHeld && input.x>0);
  d.getElementById('btn-atk').fire('pointerdown',{button:0,pointerId:9});
  const pose=[p.x,p.y,p.vx,p.vy];
  d.fire('pause');
  d.fire('pause');
  d.fire('resume');
  g.loop(4500);
  assert.deepEqual([p.x,p.y,p.vx,p.vy],pose);
  assert.equal(d.getElementById('pause-modal').hidden,false);
  assert.ok(!input.x && !input.jumpHeld && !input.atkPressed && !input.jumpBuffer);
  g.pauseGame(false);
  g.loop(4520);
  assert.ok(p.y<pose[1] && p.atkCd===0);
});
