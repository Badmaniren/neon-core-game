const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('./support/game.cjs');
const storage = require('./support/storage.cjs');

const get=(g,id)=>g.document.getElementById(id);
const take=(g,id)=>g.Relics.byId.get(id).apply(g.player);
const ids=entries=>Array.from(entries,r=>r.id).sort();

test('the altar and both book pages reveal full previews without granting anything',()=>{
  const db=storage(),g=game(.42,{storage:db});
  take(g,'bell');
  const before=db.writes.length;
  const {profile}=g.attempts;
  for (const r of g.Relics.pool) g.Relics.preview(g.player,r);
  const hypothetical=g.newRun();
  g.Relics.byId.get('hammer').apply(hypothetical);
  g.openRelicModal();
  const cards=get(g,'cards-container').children;
  const pick=cards.find(c=>c.classList.contains('linked'));
  assert.ok(pick);
  assert.match(pick.innerHTML,/class="preview"/);
  const chosen=g.Relics.byId.get(pick.dataset.relic);
  const expected=ids(g.Relics.preview(g.player,chosen).gained);
  get(g,'altar-book').click();
  assert.equal(get(g,'book-known').textContent,'Открыто 0/13');
  assert.match(get(g,'book-content').innerHTML,/Можно собрать у алтаря/);
  get(g,'book-items').click();
  assert.equal(get(g,'book-known').textContent,'Найдено 1/12');
  assert.equal((get(g,'book-content').innerHTML.match(/class="discovered"/g)||[]).length,1);
  pick.click();
  assert.equal(db.writes.length,before);
  assert.deepEqual([...profile.relics],['bell']);
  assert.deepEqual([...profile.links],[]);
  get(g,'book-back').click();
  pick.click();
  pick.click();
  assert.deepEqual([...profile.relics],['bell',chosen.id]);
  assert.deepEqual([...profile.links].sort(),expected);
  assert.equal(db.writes.length,before+2,'item and all new links share one mirrored write');
});

test('same item, failed acquisition and swapping a weapon never revoke or duplicate a discovery',()=>{
  const db=storage(),g=game(.82,{storage:db});
  const {profile}=g.attempts;
  take(g,'spur');take(g,'daggers');
  assert.equal(g.player.links.cinder,true);
  take(g,'hammer');
  assert.equal(g.player.links.cinder,undefined);
  assert.deepEqual([...profile.links],['cinder']);
  const before=db.writes.length;
  assert.equal(take(g,'spur'),false);
  take(g,'hammer');
  take(g,'daggers');
  assert.equal(g.player.links.cinder,true);
  assert.equal(g.player.ranks.hammer,2);
  assert.equal(g.player.ranks.daggers,2);
  assert.deepEqual([...profile.relics],['spur','daggers','hammer']);
  assert.deepEqual([...profile.links],['cinder']);
  assert.equal(db.writes.length,before);
  g.hurtPlayer(150,0);
  take(g,'lantern');
  assert.equal(profile.relics.includes('lantern'),false);
  g.restore();
  assert.ok(g.Relics.byId.get('spur').available(g.player));
  assert.equal(Object.keys(g.player.ranks).length,0);
  assert.equal(Object.keys(g.player.links).length,0);
  assert.equal(profile.links[0],'cinder');
});

test('an unfinished fight saves new discoveries immediately without committing pending kills or ash',()=>{
  const db=storage(),g=game(.82,{storage:db});
  g.attempts.earn(12,'stalker');
  g.attempts.confirm();
  g.enterRoom(2);
  g.attempts.earn(25,'warden');
  take(g,'vamp');take(g,'lantern');take(g,'aegis');
  assert.equal(g.player.souls,37);
  const restored=game(.82,{start:false,storage:db});
  const {profile}=restored.attempts;
  assert.equal(profile.lastRun.outcome,'interrupted');
  assert.equal(profile.ash,12);
  assert.equal(profile.kills,1);
  assert.deepEqual([...profile.relics],['vamp','lantern','aegis']);
  assert.deepEqual([...profile.links].sort(),['feast','overflow','watch']);
  restored.restore();
  assert.equal(restored.player.vampOnKill,0);
  assert.equal(restored.player.souls,0);
  assert.equal(restored.player.relics.length,0);
});

test('all relics and links persist through death, reload and a clean run without locking offers',()=>{
  const db=storage(),g=game(.24,{storage:db});
  for (const r of g.Relics.pool) if (!r.weapon) take(g,r.id);
  for (const r of g.Relics.pool) if (r.weapon) take(g,r.id);
  const {links,pool}=g.Relics;
  assert.deepEqual([...g.attempts.profile.relics].sort(),ids(pool));
  assert.deepEqual([...g.attempts.profile.links].sort(),ids(links));
  g.hurtPlayer(999,0);
  const next=game(.24,{storage:db});
  assert.equal(next.progress.status,'');
  assert.equal(next.attempts.profile.started,2);
  for (const r of next.Relics.pool) assert.ok(r.available(next.player),r.id);
  next.openRelicModal();
  for (const c of get(next,'cards-container').children) assert.match(c.innerHTML,/class="discovered"/);
  get(next,'altar-book').click();
  for(const [tab,registry,label] of [['links',links,'Открыто'],['items',pool,'Найдено']]){
    get(next,'book-'+tab).click();
    assert.equal(get(next,'book-known').textContent,label+' '+registry.length+'/'+registry.length);
    assert.equal(get(next,'book-count').textContent,'0 / '+registry.length);
    const all=get(next,'book-content').innerHTML;
    assert.equal((all.match(/class="discovered"/g)||[]).length,registry.length);
    for(const entry of registry) assert.ok(all.includes(entry.name));
  }
});
