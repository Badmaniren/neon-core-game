const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('./support/game.cjs');

function scene(type,x,fy=435) {
  const g=game(.55);
  const w=g.WORLD,p=g.player;
  w.platforms=w.platforms.slice(0,3);
  const e=g.createEnemyObj(type,0,fy,1);
  e.x=x-e.w/2;
  w.enemies=[e];
  const tick=()=>g.updateEnemy(e,g.Physics.STEP,p.x+p.w/2,p.y+p.h/2);
  return {g,w,p,e,tick};
}

test('pursuers land each tier once while chasing the far end of a mirrored overhang', () => {
  for (const type of ['stalker','warden']) for (const direction of [-1,1]) for (const start of [-60,260]) {
    const x=v=>790+direction*v;
    const {w,p,e,tick}=scene(type,x(start));
    const platform=(left,y,width)=>w.platforms.push({x:Math.min(x(left),x(left+width)),y,w:width,h:22,type:'plat'});
    platform(0,335,192);
    platform(96,235,160);
    p.x=x(247)-p.w/2;
    p.y=235-p.h;
    e.alert=true;
    const landed=[];
    for (let n=0;n<720 && p.hp===p.maxHp;n++) {
      const grounded=e.grounded;
      tick();
      if (!grounded && e.grounded) landed.push(e.y+e.h);
    }
    assert.deepEqual(landed,[335,235],type+' missed its landing');
    assert.equal(p.hp,p.maxHp-e.dmg);
  }
});

test('an enemy does not jump at a disconnected ledge when the player jumps on the floor', () => {
  const {p,w,e,tick}=scene('stalker',500);
  w.platforms.push({x:350,y:335,w:176,h:22,type:'plat'});
  Object.assign(p,{x:572,y:435-96-p.h,grounded:false});
  for (let n=0;n<32;n++) {
    tick();
    assert.ok(e.grounded);
  }
  Object.assign(p,{y:435-p.h,grounded:true});
  for (let n=0;n<156 && p.hp===100;n++) tick();
  assert.equal(p.hp,100-e.dmg);
});

test('a pursuer waits for the jumping player instead of repeatedly exchanging floors', () => {
  for (const [from,to] of [[435,335],[335,435]]) {
    const {w,p,e,tick}=scene('stalker',550,from);
    w.platforms.push({x:460,y:335,w:192,h:22,type:'plat'});
    Object.assign(p,{x:528,y:to-p.h-3,grounded:false,vy:from>to ? -125 : -530});
    tick();
    assert.ok(e.grounded && e.y+e.h===from,'must not swap tiers under an airborne target');
    Object.assign(p,{grounded:true,y:to-p.h,vy:0});
    for (let n=0;n<200 && p.hp===100;n++) tick();
    assert.equal(p.hp,100-e.dmg);
    assert.equal(e.y+e.h,to);
  }
});

test('an alerted enemy loses sight behind stone and can resume the chase', () => {
  const {g,p,w,e,tick}=scene('warden',610);
  w.platforms.push({x:672,y:285,w:48,h:150,type:'wall'});
  p.x=545;
  for (let i=0;i<4;i++) tick();
  assert.ok(e.alert);
  p.x=745;
  for (let i=0;i<230;i++) tick();
  assert.ok(!e.alert && Math.abs(e.vx)<1);
  assert.equal(p.hp,100);
  assert.ok(e.x+e.w<=672);
  p.x=480;
  for (let i=0;i<290 && p.hp===100;i++) tick();
  assert.equal(p.hp,100-e.dmg);
  assert.ok(g.hasLineOfSight(e.x,e.y,p.x,p.y));
});

test('each attack telegraphs for its full windup and gives a safe recovery after one hit', () => {
  for (const [type,windup,recover] of [
    ['stalker',.42,.16],['warden',.55,.26],['wraith',.46,.2],['boss',.65,.36]
  ]) {
    const {g,e,p,tick}=scene(type,450);
    p.x=410-p.w/2;
    e.atkCooldown=0;
    tick();
    assert.equal(e.state,'windup',type);
    assert.equal(e.atkDuration,windup);
    const dt=g.Physics.STEP;
    let time=0;
    while(e.state==='windup' && time<1) {
      assert.equal(p.hp,100);
      tick();
      time+=dt;
    }
    assert.ok(time+1e-8>=windup && time<=windup+dt+1e-8);
    assert.equal(p.hp,100-e.dmg);
    p.invuln=0;
    for (let i=0;i<14;i++) tick();
    assert.equal(e.state,'recover');
    const x=e.x;
    p.x=e.x+90;
    for (let i=0;i<Math.floor((recover-.04)/dt);i++) tick();
    assert.equal(e.state,'recover');
    assert.equal(e.facing,-1);
    assert.ok(Math.abs(e.x-x)<16);
    assert.equal(p.hp,100-e.dmg);
    for (let i=0;i<20;i++) tick();
    assert.equal(e.state,'chase');
    assert.ok(e.atkCooldown>0);
  }
});

test('the wraith commits to a height at the start of its tell', () => {
  const {p,e,tick}=scene('wraith',510);
  p.x=460;
  e.atkCooldown=0;
  tick();
  assert.equal(e.state,'windup');
  const y=e.y;
  p.y-=100;
  for (let i=0;i<70;i++) tick();
  assert.equal(p.hp,100);
  assert.ok(Math.abs(e.y-y)<15);
  assert.equal(e.state,'recover');
  for (let i=0;i<100;i++) tick();
  assert.ok(e.y<y-70,'resumes vertical pursuit');
});

test('boss windup by either arena wall or on a balcony produces no hidden ground wave', () => {
  for (const platform of [false,true]) for (const face of [-1,1]) {
    const x=platform ? 640 : face>0 ? 1246 : 54;
    const y=platform ? 335 : 435;
    const {p,w,e,tick}=scene('boss',x,y);
    w.roomWidth=1300;
    w.platforms[2].x=1300;
    if (platform) w.platforms.push({type:'plat',x:544,y,w:192,h:22});
    p.x=x+face*36-p.w/2;
    p.y=y-p.h;
    e.atkCooldown=0;
    tick();
    assert.equal(e.state,'windup');
    assert.equal(e.waveReady,false);
    for (let i=0;i<120;i++) tick();
    assert.equal(p.hp,100-e.dmg);
    assert.equal(w.shockwaves.length,0);
    assert.ok(e.x>=0 && e.x+e.w<=1300);
  }
});

test('a crowded fighter plants the rear foot without turning or stepping off the ledge', () => {
  for (const atEdge of [false,true]) {
    const {p,w,e,tick}=scene('warden',550,335);
    w.platforms.push({type:'plat',x:atEdge ? 378 : 442,y:335,w:192,h:22});
    p.y=335-p.h;
    p.x=545-p.w/2;
    e.atkCooldown=0;
    const start=e.x;
    for (let i=0;i<60;i++) tick();
    assert.equal(e.facing,-1);
    assert.equal(e.y+e.h,335);
    if (atEdge) assert.equal(e.x,start);
    else assert.ok(e.x-start>20 && e.x-start<44);
    assert.equal(p.hp,100);
  }
});

test('a recovery roll can escape a corner after a hit from a mixed group', () => {
  for (const sign of [1,-1]) {
    const {g,w,p}=scene('warden',300);
    const x=sign===1 ? 17 : w.roomWidth-17;
    p.x=x-p.w/2;
    w.enemies=['warden','wraith','stalker','warden'].map((type,k)=>{
      const e=g.createEnemyObj(type,x+sign*(57+k*45)-18,w.FLOOR_Y,1);
      e.atkCooldown=.1*(k+1);
      return e;
    });
    let first;
    for (let k=0;k<420;k++) {
      if (k%10===0 && p.hp<100 && !first) {
        first=p.hp;
        g.input.x=sign;
        g.input.dashPressed=true;
      }
      g.update(g.Physics.STEP);
    }
    assert.ok(first<100);
    assert.equal(p.hp,first);
    assert.ok((p.x+p.w/2-x)*sign>400);
  }
});
