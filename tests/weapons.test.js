const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const game = require('./support/game.cjs');

function scene(id, step=1, facing=1) {
  const g=game(.89);
  const {player:p,WORLD:w,Physics:{STEP:dt}}=g;
  w.platforms=w.platforms.slice(0,3);
  w.barrels=[];
  w.chandeliers=[];
  w.chains=[];
  if (id!=='greatsword') g.Relics.byId.get(id).apply(p);
  Object.assign(p,{x:660,facing,comboStep:step-1,comboWindow:step>1?.4:0});
  function enemy(distance=40,rise=0) {
    const e=g.createEnemyObj('stalker',p.x+distance*facing,w.FLOOR_Y-rise,1,1000);
    w.enemies.push(e);
    return e;
  }
  const tick=()=>g.updateActions(dt);
  return {g,p,w,dt,enemy,tick};
}

for (const gear of ['greatsword','daggers','hammer','cleaver']) {
  test(gear+' contacts on the extended pose, never behind or past the tip and only once', () => {
    for (const step of [1,2,3]) for (const dir of [-1,1]) {
      const {g,p,enemy,tick}=scene(gear,step,dir);
      g.startAttackSwing();
      const reach=g.attackReach(p);
      const near=enemy(28), edge=enemy(reach+15), far=enemy(reach+17), back=enemy(-25);
      const high=enemy(34,100), low=enemy(34,-84);
      let contact, previous=-1;
      for (let n=0;n<80 && p.atkTimer>0;n++) {
        const phase=g.swingPhase(p);
        assert.ok(phase>=previous && phase<=1);
        previous=phase;
        if (!contact && near.hp<1000) {
          contact=phase;
          const [tx,ty]=vm.runInContext('ATLAS[player.weaponType]["swing"+player.comboStep][5].slice(6)',g);
          assert.equal(Math.round(phase*12),5);
          assert.ok(Math.abs(reach-p.rangeBonus-tx)<=10);
          assert.ok(ty>=-48 && ty<=-28);
        }
        tick();
      }
      assert.ok(contact && p.atkHitChecked && !p.swing);
      assert.equal(near.wounds.length,1);
      assert.equal(edge.wounds.length,1);
      for (const e of [far,back,high,low]) assert.equal(e.hp,1000);
      assert.equal(near.hp,edge.hp);
    }
  });

  test(gear+' catches a late entrant but not a recovering target or one behind a column', () => {
    for (const dir of [-1,1]) {
      const {g,p,w,enemy,tick}=scene(gear,3,dir);
      g.Relics.byId.get('bell').apply(p);
      g.startAttackSwing();
      const first=enemy(25);
      const late=enemy(170), recovery=enemy(190);
      const behind=enemy(74);
      w.platforms.push({x:p.x+16+dir*50-3,y:260,h:175,w:6,type:'wall'});
      for (let n=0;n<90 && first.hp===1000;n++) tick();
      assert.ok(first.hp<1000);
      assert.ok(p.swing && !p.atkHitChecked);
      late.x=p.x+dir*32;
      tick();
      assert.equal(late.hp,first.hp);
      for(let n=0;n<20 && p.swing;n++) tick();
      recovery.x=p.x+dir*32;
      for(let n=0;n<60;n++) tick();
      assert.equal(recovery.hp,1000);
      assert.equal(behind.hp,1000);
      assert.equal(first.wounds.length+late.wounds.length,2);
      assert.equal(w.echoes.length,1,'one bell per cleave across all active samples');
    }
  });

  test(gear+' can strike in the air, and damage or a roll interrupts the pending contact', () => {
    for (const mode of ['air','damage','roll','guard']) {
      const {g,p,enemy,dt}=scene(gear);
      p.grounded=false;
      p.y-=90;
      const e=enemy(40,90);
      e.state='stagger';e.timer=.7;
      g.input.atkPressed=true;
      g.update(dt);
      if(mode==='damage') g.hurtPlayer(5,-50);
      if(mode==='roll') g.input.dashPressed=true;
      if(mode==='guard') g.input.parryPressed=true;
      for(let i=0;i<35;i++) g.update(dt);
      assert.equal(e.wounds.length,mode==='damage'||mode==='roll'?0:1,mode);
      assert.ok(!p.swing);
      assert.ok(p.parryWindow<=0);
    }
  });
}

test('windup, hit-stop and shake communicate three different weapon weights', () => {
  const timings=[];
  for (const gear of ['daggers','greatsword','hammer']) {
    const {g,p,enemy,tick,dt,w}=scene(gear);
    const e=enemy();
    g.startAttackSwing();
    let i=0;
    while(e.hp===1000 && i<72) {i++;tick();}
    const stop=vm.runInContext('hitstopTimer',g);
    timings.push([i*dt,stop,g.cam.shake]);
    assert.ok(w.particles.some(pt=>pt.streak));
    const elapsed=p.atkTimer;
    g.update(dt);
    assert.equal(p.atkTimer,elapsed);
    assert.ok(stop>0 && stop<.08);
  }
  for (let i=0;i<3;i++) assert.ok(timings[0][i]<timings[1][i] && timings[1][i]<timings[2][i]);
});

test('a miss never plays impact feedback and only a missed heavy finisher overbalances', () => {
  for(const gear of ['greatsword','daggers','hammer']) for(const step of [1,2,3]) {
    const {p,g,w,tick}=scene(gear,step);
    g.startAttackSwing();
    for(let i=0;i<80;i++) tick();
    assert.equal(vm.runInContext('hitstopTimer',g),0);
    assert.equal(w.particles.some(pt=>pt.streak),false);
    assert.equal(p.offBalanceTimer>0,step===3 && gear!=='daggers');
  }
});

test('releasing the stick brakes near a foe while deliberate movement can cross', () => {
  for (const pressed of [false,true]) {
    const {p,g,enemy,dt}=scene('greatsword');
    const e=enemy(43);
    e.state='stunned';
    e.timer=2;
    p.vx=p.moveSpeed;
    g.input.x=+pressed;
    for(let i=0;i<24;i++) g.update(dt);
    assert.ok(pressed?p.x>e.x:e.x-p.x>=32);
  }
});
