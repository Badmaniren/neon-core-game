const test=require('node:test');
const assert=require('node:assert/strict');
const game=require('./support/game.cjs');

test('the same clocked combat inputs produce identical contacts and recovery at 30, 60, 90 and 120 Hz',()=>{
  function trace(hz) {
    const g=game(.89);
    const {player:p,WORLD:w,input}=g;
    w.platforms=w.platforms.slice(0,3);
    w.chandeliers=[];
    w.barrels=[];
    p.x=520;
    for (const id of ['daggers','bell','frost','shock','spur','aegis']) g.Relics.byId.get(id).apply(p);
    for (const dx of [45,88,154]) w.enemies.push(g.createEnemyObj('stalker',p.x+dx,w.FLOOR_Y,1,1000));
    const first=w.enemies[0];
    Object.assign(first,{state:'windup',timer:.05});
    const states=[];
    for (let tenth=0;tenth<45;tenth++) {
      if (!tenth) input.parryPressed=true;
      if ([2,4,6,16,19,21,30].includes(tenth)) input.atkPressed=true;
      if ([10,23,37].includes(tenth)) input.dashPressed=true;
      if (tenth===27) {input.jumpBuffer=.16;input.jumpHeld=true;}
      if (tenth===29) input.jumpHeld=false;
      input.x=tenth<4?0:tenth<26?1:-1;
      for(let j=1;j<=hz/10;j++) g.loop(tenth*100+j*1000/hz);
      states.push({
        pose:[p.x,p.y,p.vx,p.vy], hp:p.hp, ward:p.ward, combo:p.comboStep,
        attack:p.atkTimer, dodge:p.dashCd, souls:p.souls, echoes:w.echoes.length,
        particles:w.particles.length, enemies:Array.from(w.enemies,e=>[e.x,e.hp,e.state,e.timer])
      });
    }
    assert.ok(states.some(s=>s.ward===14),'parry');
    assert.ok(first.hp<1000,'damage');
    assert.ok(states.some(s=>s.dodge>0),'dodge');
    return states;
  }
  const baseline=trace(120);
  for (const hz of [30,60,90]) assert.deepEqual(trace(hz),baseline,hz+' Hz');
});

test('burst budgets hold, effects expire and repeated deaths do not carry room objects',()=>{
  const g=game(.3);
  const {player:p,WORLD:w,Physics:{STEP}}=g;
  const temporary=['particles','lightningBolts','floatTexts','relicFx','wisps','fissures','echoes',
    'shockwaves','bloodStains','corpses','droppedWeapons','lootOrbs'];
  for(let i=0;i<32;i++) {
    g.enterRoom(2+i%8);
    g.spawnParticles(200,340,'#ffffff',720);
    for(let n=0;n<40;n++) {
      g.spawnLightningBolt(300,300,350,330);
      g.addFloatText(20*(n%20),300-45*Math.floor(n/20),'8');
      g.RelicCombat.attune(g.RELIC_POOL[0]);
    }
    assert.equal(w.particles.length,340);
    assert.equal(w.lightningBolts.length,24);
    assert.equal(w.relicFx.length,32);
    assert.equal(w.floatTexts.length,28);
    if(i%2) {
      for(let j=1;j<=120;j++) {
        g.updateEffects(STEP);
        g.RelicCombat.tick(STEP);
        if (j===95) assert.equal(w.floatTexts.length,28);
        if (j===96) assert.equal(w.floatTexts.length,0);
        if (j===119) assert.equal(w.relicFx.length,32);
      }
      for(const k of temporary) assert.equal(w[k].length,0,k);
    }
    g.hurtPlayer(500,0);
    g.loop((i+1)*1000);
    g.restore();
    assert.equal(w.roomIndex,1);
    assert.equal(p.hp,100);
    for(const k of temporary) assert.equal(w[k].length,0,k);
  }
});
