const assert = require('node:assert/strict');
const test = require('node:test');
const game = require('./support/game.cjs');
const storage = require('./support/storage.cjs');

const boot = db => game(.89,{start:false,storage:db});
const start = g => g.document.getElementById('btn-summon').click();
function pack(g,...types) {
  const w=g.WORLD;
  return w.enemies=types.map((kind,i)=>g.createEnemyObj(kind,300+i*100,w.FLOOR_Y,w.roomIndex,10));
}
function kill(g,e) { g.applyAnatomyDamage(e,50,10,false,'greatsword'); }
function pickup(g) {
  const {player:p,WORLD:w}=g;
  const x=p.x+p.w/2,y=p.y+p.h/2;
  w.lootOrbs.push({type:'soul',val:15,x,y,vx:0,vy:0});
  g.updateProps(g.Physics.STEP,x,y);
}

test('first launch, deliberate summon, death and second summon form separate transitions',()=>{
  const db=storage(),g=boot(db);
  const {attempts:a,player:p}=g;
  assert.equal(a.current,null);
  assert.equal(a.profile.summoned,false);
  assert.equal(g.document.getElementById('ritual-title').textContent,'Первый призыв');
  g.loop(500);
  g.hurtPlayer(1000,0);
  assert.equal(db.writes.length,0);
  start(g);
  const id=a.current.id;
  start(g);
  assert.equal(a.profile.started,1);
  assert.equal(a.profile.summoned,true);
  assert.equal(a.current.room,1);
  const [e,f]=pack(g,'stalker','warden');
  kill(g,e);
  g.hurtPlayer(1000,0);
  assert.equal(p.hp,0);
  assert.equal(a.current,null);
  assert.equal(a.profile.lastRun.id,id);
  assert.equal(a.profile.lastRun.outcome,'death');
  assert.equal(a.profile.ash,12,'death banks even the unfinished room');
  assert.equal(a.profile.totalAsh,12);
  assert.equal(a.profile.deaths,1);
  assert.equal(a.profile.completed,1);
  assert.equal(a.profile.interrupted,0);
  assert.equal(g.WORLD.enemies[1],f,'the fatal tick did not replace the room');
  assert.ok(g.ritual.hidden);
  start(g);
  assert.equal(a.current,null,'cannot skip death by tapping through a hidden dialog');
  g.awaitReturn();
  g.loop(9000);
  assert.equal(a.profile.started,1);
  assert.equal(g.document.getElementById('ritual-title').textContent,'Ритуал возвращения');
  start(g);
  assert.equal(a.profile.started,2);
  assert.notEqual(a.current.id,id);
  assert.equal(p.souls,0);
  assert.equal(p.hp,100);
  assert.equal(a.profile.ash,12);
  assert.equal(g.progress.status,'');
});

test('one payment for simultaneous deaths, duplicate callbacks and stale enemy events',()=>{
  const g=game(.89);
  const {attempts:a,player:p}=g, id=a.current.id;
  const [victim,late]=pack(g,'warden','stalker');
  kill(g,victim);
  g.finishEnemy(victim,0,'hammer');
  assert.equal(p.souls,25);
  p.hp=1;
  for(let i=0;i<4;i++) g.WORLD.shockwaves.push({x:p.x+16,vx:1,life:.2});
  g.update(g.Physics.STEP);
  g.hurtPlayer(1000,0);
  g.endAttempt();
  kill(g,late);
  g.finishEnemy(late,0,'hammer');
  assert.equal(a.finish(id,'death'),false);
  assert.deepEqual([a.profile.deaths,a.profile.kills,a.profile.totalAsh],[1,1,25]);
  g.restore();
  assert.equal(a.finish(id,'victory'),false);
  g.finishEnemy(late,0,'greatsword');
  assert.equal(late.deathHandled,undefined);
  assert.equal(p.souls,0);
  assert.equal(a.current.kills,0);
  assert.equal(a.profile.ash,25);
});

test('the first room is a location, including direct entry after a boss',()=>{
  const g=game(.32);
  g.enterRoom(3);
  const id=g.attempts.current.id;
  const [boss]=pack(g,'boss');
  kill(g,boss);
  g.enterRoom(1);
  const {profile,current}=g.attempts;
  assert.equal(current.room,1);
  assert.equal(current.id,id);
  assert.equal(current.ash,120);
  assert.equal(current.bosses,1);
  assert.equal(profile.bestRoom,3);
  assert.deepEqual([profile.started,profile.deaths,profile.completed,profile.ash],[1,0,0,0]);
  assert.equal(g.progress.status,'');
  g.hurtPlayer(999,0);
  assert.equal(profile.ash,120);
  assert.equal(profile.lastRun.room,3);
});

test('real rewards across three cleared rooms plus the fatal room survive repeated loads exactly once',()=>{
  const db=storage(),g=game(.67,{storage:db});
  const {attempts:a,player:p}=g;
  for (const [room,types,expected] of [[1,['stalker','wraith'],24],[2,['warden'],49],[3,['boss'],169]]){
    g.enterRoom(room);
    for(const e of pack(g,...types))kill(g,e);
    assert.equal(a.current.ash,expected);
    assert.equal(g.progress.data.checkpoint.ash,expected);
    assert.equal(a.profile.ash,0);
  }
  g.enterRoom(4);
  const [e]=pack(g,'stalker','warden');
  kill(g,e);
  pickup(g);
  assert.equal(p.souls,196);
  g.hurtPlayer(1000,0);
  // Close the process before any more animation frames.
  for(let i=0;i<6;i++) {
    const restored=boot(db);
    const q=restored.attempts.profile;
    assert.equal(restored.attempts.current,null);
    assert.equal(restored.progress.data.checkpoint,null);
    assert.equal(restored.progress.status,'');
    assert.deepEqual([q.deaths,q.completed,q.interrupted,q.kills,q.bosses,q.ash,q.totalAsh,q.bestRoom],
      [1,1,0,5,1,196,196,4]);
  }
});

test('interruption pays only confirmed kills and ash, including a late pickup in a cleared room',()=>{
  const db=storage(),g=game(.6,{storage:db});
  const [first,second]=pack(g,'stalker','warden');
  kill(g,first);
  assert.equal(g.progress.data.checkpoint.ash,0);
  kill(g,second);
  assert.equal(g.progress.data.checkpoint.ash,37);
  pickup(g);
  assert.equal(g.progress.data.checkpoint.ash,52);
  g.enterRoom(2);
  const [third]=pack(g,'stalker','warden');
  kill(g,third);
  pickup(g);
  assert.equal(g.player.souls,79);
  const before=db.writes.length;
  for(let i=0;i<5;i++){
    const copy=boot(db);
    const q=copy.attempts.profile;
    assert.equal(q.lastRun.outcome,'interrupted');
    assert.equal(q.lastRun.room,2);
    assert.equal(q.lastRun.clearedRoom,1);
    assert.deepEqual([q.ash,q.totalAsh,q.kills,q.started,q.deaths,q.completed,q.interrupted],[52,52,2,1,0,0,1]);
    assert.equal(copy.WORLD.enemies.length,0);
    assert.equal(copy.progress.status,'');
  }
  assert.equal(db.writes.length,before+2,'only one mirrored settlement');
});

test('interrupted first room has no phantom death, win or reward',()=>{
  const db=storage(),g=game(.6,{storage:db});
  const [victim]=pack(g,'boss','warden');
  kill(g,victim);
  const recovered=boot(db);
  const q=recovered.attempts.profile;
  assert.deepEqual([q.ash,q.kills,q.bosses,q.deaths,q.completed,q.victories,q.interrupted],[0,0,0,0,0,0,1]);
  start(recovered);
  const a=recovered.attempts;
  const id=a.current.id;
  assert.equal(a.finish(id,'victory'),true);
  assert.equal(a.finish(id,'death'),false);
  assert.deepEqual([q.started,q.completed,q.victories,q.deaths,q.interrupted],[2,1,1,0,1]);
  assert.equal(boot(db).attempts.profile.lastRun.outcome,'victory');
});

test('ordinary pauses, background events and 1200 ticks never settle or write per frame',()=>{
  const db=storage(),g=game(.5,{storage:db});
  const {attempts:a,document:d,Physics:{STEP}}=g;
  const id=a.current.id;
  g.update(STEP);
  const n=db.writes.length;
  for(let i=1;i<1200;i++)g.update(STEP);
  assert.ok(Math.abs(a.current.seconds-10)<1e-8);
  assert.equal(db.writes.length,n);
  g.fire('blur');d.fire('pause');d.hidden=true;d.fire('visibilitychange');g.fire('pagehide');
  const time=a.current.seconds;
  g.loop(5000);
  d.hidden=false;d.fire('resume');g.fire('pageshow');
  assert.equal(a.current.seconds,time);
  assert.equal(a.current.id,id);
  assert.equal(a.profile.lastRun,null);
  assert.equal(db.writes.length,n);
  g.pauseGame(false);
  g.update(STEP);
  assert.ok(a.current.seconds>time);
  g.hurtPlayer(1000,0);
  assert.equal(a.profile.lastRun.timeMs,10008);
});

test('a failed settlement remains playable in memory and never doubles a durable checkpoint',()=>{
  const db=storage(),g=game(.9,{storage:db});
  kill(g,pack(g,'warden')[0]);
  db.fail='ashen.progress';
  g.hurtPlayer(1000,0);
  assert.equal(g.attempts.profile.ash,25);
  assert.equal(g.progress.status,'write');
  g.restore();
  assert.equal(g.player.hp,100);
  assert.equal(g.player.souls,0);
  db.fail=null;
  const resumed=boot(db);
  assert.equal(resumed.attempts.profile.ash,25);
  assert.equal(resumed.attempts.profile.lastRun.outcome,'interrupted');
  assert.equal(boot(db).attempts.profile.ash,25);
});

test('100 death cycles retain one summary, reset every build and keep unrelated settings',()=>{
  const db=storage({'ashen.feedback.v1':'{"sound":false,"shake":false,"haptics":false}'});
  let g=game(.95,{storage:db});
  const ids=new Set();
  for(let i=1;i<=100;i++){
    const {attempts:a,player:p}=g;
    assert.ok(!ids.has(a.current.id));ids.add(a.current.id);
    assert.equal(p.weaponType,'greatsword');
    assert.equal(p.relics.length,0);
    assert.equal(p.maxHp,100);
    assert.equal(a.current.seconds,0);
    for (const id of ['poise','hammer','star']) g.Relics.byId.get(id).apply(p);
    assert.equal(a.current.weapon,'hammer');
    assert.equal(a.current.relics.poise,1);
    kill(g,pack(g,'warden')[0]);
    g.hurtPlayer(1000,0);
    g.awaitReturn();
    if (i%10===0) g=boot(db);
    assert.equal(g.attempts.profile.deaths,i);
    assert.equal(g.attempts.profile.ash,i*25);
    assert.equal(g.progress.status,'');
    start(g);
  }
  assert.ok(db.getItem('ashen.progress').length<1024);
  assert.equal(db.getItem('ashen.feedback.v1'),'{"sound":false,"shake":false,"haptics":false}');
});
