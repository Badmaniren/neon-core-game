// Real browser storage, rendering and inputs. Move directly to the shrine/door
// and inject lethal damage so this checks accounting, not the platform route.
const assert = require('node:assert/strict');

async function checkRitualLayout(page) {
  const layouts = [[500,240],[500,240,40,16],[568,320],[640,300],[844,390,48,16],[932,430],
    [1000,480],[1024,768],[320,568]];
  for (const [width,height,right=0,bottom=0] of layouts) {
    await page.setViewportSize({width,height});
    const result = await page.evaluate(({right,bottom})=>{
      const style=document.documentElement.style;
      style.setProperty('--safe-area-inset-right',right+'px');
      style.setProperty('--safe-area-inset-bottom',bottom+'px');
      const b=summon.getBoundingClientRect();
      const art=document.getElementById('ritual-art');
      const errors=[];
      if (ritual.scrollHeight>innerHeight+1 || ritual.scrollWidth>innerWidth+1) errors.push('scroll');
      if (b.height<44 || b.left<0 || b.right>innerWidth-right || b.bottom>innerHeight-bottom ||
          document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)!==summon) errors.push('button');
      const memory=document.getElementById('btn-memory');
      if (!memory.hidden) {
        const m=memory.getBoundingClientRect();
        if (m.height<44 || m.width<44 || m.left<b.right || m.right>innerWidth-right ||
            m.bottom>innerHeight-bottom || document.elementFromPoint(m.x+m.width/2,m.y+m.height/2)!==memory) errors.push('memory');
      }
      if (art.getContext('2d').getImageData(260,188,1,1).data[3]!==255) errors.push('illustration');
      for (const field of ritual.querySelectorAll('dd,dt,h1,.kicker,#interruption,#ritual-warning')) {
        const r=field.getBoundingClientRect();
        if (r.width && (r.left<0 || r.top<0 || r.right>innerWidth-right+1 || r.bottom>b.y)) {
          errors.push(field.textContent);
        }
      }
      return errors;
    },{right,bottom});
    assert.deepEqual(result,[],width+'×'+height+' '+result.join(', '));
  }
  await page.setViewportSize({width:844,height:390});
}

const summary = page => page.evaluate(()=>JSON.parse(localStorage.getItem('ashen.progress')));
async function clearRoom(page) {
  const types=await page.evaluate(()=>{
    const enemies=[...WORLD.enemies];
    for (const e of enemies) {
      applyAnatomyDamage(e,e.hp+1,0,false,'greatsword');
      finishEnemy(e,0,'greatsword'); // redundant lethal event
    }
    return enemies.map(e=>e.type);
  });
  assert.ok(types.length);
  await page.waitForFunction(()=>WORLD.enemies.length===0);
  return types;
}

async function interact(page,target) {
  await page.evaluate(target=>{
    const spot=WORLD[target];
    player.x=spot.x-player.w/2;
    player.y=spot.y-player.h;
    player.vx=player.vy=0;
  },target);
  await page.waitForFunction(target=>interaction===target,target);
  await page.tap('#btn-use');
}

async function pick(page,linked) {
  const before=await summary(page);
  await interact(page,'shrine');
  await page.tap('#altar-book');
  await page.tap('#book-items');
  assert.equal(await page.locator('#book-content [data-offer]').count(),3);
  await page.tap('#book-links');
  if (linked) assert.ok(await page.locator('.pair.possible').count());
  await page.tap('#book-back');
  assert.deepEqual(await summary(page),before);
  // One passive at the first altar guarantees a viable pair at the second.
  const choice=await page.evaluate(linked=>Array.from(cardsContainer.children).find(c=>linked ?
    c.classList.contains('linked') : !Relics.byId.get(c.dataset.relic).weapon)?.dataset.relic,linked);
  assert.ok(choice);
  await page.tap('.relic-card[data-relic="'+choice+'"]');
  assert.ok((await summary(page)).profile.relics.includes(choice));
  return choice;
}

module.exports=async function checkRitual(browser,url) {
  const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  const errors=[];
  context.on('weberror',event=>errors.push(event.error().message));
  context.setDefaultTimeout(7500);
  await context.addInitScript(()=>{
    let seed=711;
    Math.random=()=> (seed=seed*16807%2147483647)/2147483647;
  });
  let page;
  async function ready() {
    await page.waitForFunction(()=>Assets.ready && !ritual.hidden &&
      document.getElementById('ritual-art').getContext('2d').getImageData(260,188,1,1).data[3]===255);
  }
  async function open() {
    page=await context.newPage();
    await page.goto(url);
    await ready();
  }
  try {
    await open();
    assert.equal(await page.textContent('#ritual-title'),'Первый призыв');
    assert.equal(await page.textContent('#btn-summon'),'Начать');
    assert.equal(await summary(page),null);
    await checkRitualLayout(page);
    await page.keyboard.down('d');
    await page.keyboard.press('Enter');
    await page.keyboard.down('d'); // auto-repeat of a key held on the first screen
    await page.waitForFunction(()=>inPlay() && attempts.current.seconds>0);
    assert.ok(await page.evaluate(()=>!input.x && !input.jumpHeld && attempts.profile.started===1));
    await page.keyboard.up('d');

    const started=await summary(page);
    const cdp=await context.newCDPSession(page);
    await page.evaluate(()=>document.dispatchEvent(new Event('pause')));
    const frozen=await page.evaluate(()=>[attempts.current.seconds,player.hp,WORLD.enemies[0].x]);
    await cdp.send('Page.setWebLifecycleState',{state:'frozen'});
    await cdp.send('Page.setWebLifecycleState',{state:'active'});
    await page.evaluate(()=>document.dispatchEvent(new Event('resume')));
    await page.locator('#pause-modal').waitFor();
    assert.deepEqual(await page.evaluate(()=>[attempts.current.seconds,player.hp,WORLD.enemies[0].x]),frozen);
    await page.tap('#btn-resume');
    await page.waitForFunction(t=>attempts.current.seconds>t,frozen[0]);
    assert.deepEqual(await summary(page),started);
    assert.equal(await page.evaluate(()=>attempts.current.id),started.checkpoint.id);
    console.log('OK  first summon, held keys, background freeze and resume of the same fight');

    let ash=0, kills=0;
    const items=[];
    for (let room=1;room<=3;room++) {
      const types=await clearRoom(page);
      if (room===3) assert.deepEqual(types,['boss']);
      kills+=types.length;
      for(const type of types) ash+=type==='boss'?120:type==='warden'?25:12;
      const {profile,checkpoint}=await summary(page);
      assert.equal(profile.ash,0);
      assert.deepEqual([checkpoint.clearedRoom,checkpoint.ash,checkpoint.kills],[room,ash,kills]);
      if (room<3) items.push(await pick(page,room===2));
      await interact(page,'portal');
      await page.waitForFunction(next=>WORLD.roomIndex===next,room+1);
    }
    const beforeDeath=await summary(page);
    assert.deepEqual(beforeDeath.profile.relics,items);
    assert.equal(beforeDeath.profile.links.length,1);
    assert.equal(beforeDeath.checkpoint.bosses,1);
    await page.keyboard.down('Space');
    const extra=await page.evaluate(()=>{
      const e=WORLD.enemies[0];
      applyAnatomyDamage(e,e.hp+1,0,false,'greatsword');
      player.invuln=0;
      hurtPlayer(999,0);
      hurtPlayer(999,0);
      finishEnemy(WORLD.enemies[1],0,'greatsword');
      return e.type;
    });
    kills++;
    ash+=extra==='warden'?25:12;
    await page.locator('#ritual-modal').waitFor();
    await page.keyboard.down('Space');
    await page.keyboard.up('Space');
    await ready();
    assert.equal(await page.textContent('#ritual-title'),'Ритуал возвращения');
    assert.equal(await page.textContent('#btn-summon'),'Восстановить тело');
    assert.equal(await page.textContent('#ritual-kicker'),'Попытка 1 · Гибель');
    assert.deepEqual(await page.locator('#last-run dd').allTextContents(),['4','4',String(kills),'1','+'+ash,String(ash)]);
    const paid=await summary(page);
    const p=paid.profile;
    assert.equal(paid.checkpoint,null);
    assert.equal(p.lastRun.id,started.checkpoint.id);
    assert.deepEqual([p.started,p.completed,p.deaths,p.bosses,p.kills,p.ash,p.totalAsh],[1,1,1,1,kills,ash,ash]);
    await checkRitualLayout(page);
    console.log('OK  three cleared halls, altars, boss, fourth hall, one death and one ash payment');

    await page.reload();
    await ready();
    assert.deepEqual(await summary(page),paid);
    await page.tap('#btn-summon');
    await page.waitForFunction(()=>inPlay() && attempts.profile.started===2);
    assert.ok(await page.evaluate(()=>player.hp===100 && player.maxHp===100 &&
      !player.souls && !player.relics.length && !Object.keys(player.links).length &&
      player.weaponType==='greatsword' && !input.x && !input.jumpHeld && WORLD.roomIndex===1));
    await page.tap('#btn-pause');
    await page.tap('#pause-book');
    assert.equal(await page.textContent('#book-known'),'Найдено 2/12');
    assert.equal(await page.locator('article.item .discovered').count(),2);
    await page.tap('#book-links');
    assert.equal(await page.textContent('#book-known'),'Открыто 1/13');
    assert.equal(await page.textContent('#book-count'),'0 / 13');
    assert.equal(await page.locator('article.pair .discovered').count(),1);
    await page.tap('#book-back');
    await page.tap('#btn-resume');
    console.log('OK  reload after death, clean build, persistent book and eight ritual screen sizes');

    await clearRoom(page);
    const confirmed=(await summary(page)).checkpoint;
    await interact(page,'portal');
    await page.waitForFunction(()=>WORLD.roomIndex===2);
    const more=await page.evaluate(()=>{
      const e=WORLD.enemies[0];
      applyAnatomyDamage(e,e.hp+1,0,false,'greatsword');
      return player.souls;
    });
    assert.ok(more>confirmed.ash);
    await page.close({runBeforeUnload:false});
    await open();
    await checkRitualLayout(page);
    const interrupted=await summary(page);
    const q=interrupted.profile;
    assert.equal(q.lastRun.outcome,'interrupted');
    assert.equal(q.lastRun.id,confirmed.id);
    assert.deepEqual([q.lastRun.room,q.lastRun.clearedRoom,q.lastRun.ash,q.lastRun.kills],
      [2,1,confirmed.ash,confirmed.kills]);
    assert.deepEqual([q.deaths,q.completed,q.interrupted,q.ash,q.totalAsh],[1,1,1,ash+confirmed.ash,ash+confirmed.ash]);
    assert.equal(interrupted.checkpoint,null);
    assert.ok(await page.isVisible('#interruption'));
    assert.equal(await page.textContent('#result-bank'),String(q.ash));
    // A long total, an interrupted run and a write warning can all share
    // a short screen. Draw a preview without modifying the saved attempt.
    await page.evaluate(()=>{
      const {lastRun}=attempts.profile;
      Ritual.show({...attempts.profile, bestRoom:222, ash:1490012,
        lastRun:{...lastRun, number:1004, room:168, kills:1389, bosses:56, ash:27012}},'write');
    });
    assert.ok(await page.isVisible('#ritual-warning'));
    await checkRitualLayout(page);
    // Wider fallback glyphs can wrap the result labels and notices on a
    // short WebView. Keep the same full layout assertions for this case.
    await page.evaluate(()=>{ document.body.style.fontFamily='monospace'; });
    try { await checkRitualLayout(page); }
    finally { await page.evaluate(()=>{ document.body.style.removeProperty('font-family'); }); }
    await page.reload();
    await ready();
    assert.deepEqual(await summary(page),interrupted);
    console.log('OK  closed tab, interrupted attempt, only confirmed rewards across two restarts');

    await page.evaluate(()=>localStorage.setItem('ashen.progress','{bad'));
    await page.reload();
    await ready();
    assert.deepEqual((await summary(page)).profile,q);
    assert.ok(await page.evaluate(()=>localStorage.getItem('ashen.progress')===localStorage.getItem('ashen.progress.backup')));
    console.log('OK  backup recovery after a damaged primary save');

    // Deny the real Web Storage call at the exact moment of settlement.
    // Memory keeps the fatal room, while a cold start can only pay room 1.
    await page.tap('#btn-summon');
    await clearRoom(page);
    await interact(page,'portal');
    await page.waitForFunction(()=>WORLD.roomIndex===2);
    const durable=await summary(page);
    const inMemory=await page.evaluate(()=>{
      const enemy=WORLD.enemies[0];
      applyAnatomyDamage(enemy,enemy.hp+1,0,false,'greatsword');
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value) {
        if (key==='ashen.progress') throw new DOMException('Full','QuotaExceededError');
        return set.call(this,key,value);
      };
      try {
        hurtPlayer(999,0);
        return attempts.profile.ash;
      } finally { Storage.prototype.setItem=set; }
    });
    await page.locator('#ritual-modal').waitFor();
    const bank=durable.profile.ash+durable.checkpoint.ash;
    assert.ok(inMemory>bank);
    assert.match(await page.innerText('#ritual-warning'),/Запись недоступна/);
    assert.deepEqual(await summary(page),durable);
    await page.reload();
    await ready();
    const recovered=await summary(page);
    assert.equal(recovered.profile.ash,bank);
    assert.equal(recovered.profile.deaths,durable.profile.deaths);
    assert.deepEqual(recovered.profile.lastRun,{...durable.checkpoint,outcome:'interrupted'});
    assert.equal(recovered.checkpoint,null);
    console.log('OK  quota failure at death, visible warning and recovery of only confirmed ash');

    // The new tab has already settled the checkpoint. The stale tab may
    // continue in memory, but must never overwrite either durable slot.
    await page.tap('#btn-summon');
    await clearRoom(page);
    const stale=page, pending=await summary(stale);
    await open();
    const settled=await summary(page);
    assert.equal(settled.profile.ash,bank+pending.checkpoint.ash);
    assert.deepEqual(settled.profile.lastRun,{...pending.checkpoint,outcome:'interrupted'});
    await stale.bringToFront();
    if (await stale.isVisible('#pause-modal')) await stale.tap('#btn-resume');
    await stale.evaluate(()=>hurtPlayer(999,0));
    await stale.locator('#ritual-modal').waitFor();
    assert.match(await stale.innerText('#ritual-warning'),/другом окне/);
    await stale.close();
    await page.bringToFront();
    assert.deepEqual(await summary(page),settled);
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('ashen.progress.backup'))),settled);
    await page.reload();
    await ready();
    assert.deepEqual(await summary(page),settled);
    console.log('OK  two live tabs, one settlement and no stale overwrite of either copy');

    await page.evaluate(()=>localStorage.setItem('ashen.progress','{"version":99}'));
    const snapshot=await page.evaluate(()=>[localStorage.getItem('ashen.progress'),localStorage.getItem('ashen.progress.backup')]);
    await page.reload();
    await ready();
    assert.match(await page.textContent('#ritual-warning'),/новой версии/);
    await page.tap('#btn-summon');
    await page.evaluate(()=>hurtPlayer(999,0));
    await page.locator('#ritual-modal').waitFor();
    assert.deepEqual(await page.evaluate(()=>[localStorage.getItem('ashen.progress'),localStorage.getItem('ashen.progress.backup')]),snapshot);
    assert.ok(await page.isVisible('#ritual-warning'));
    assert.deepEqual(errors,[]);
    console.log('OK  a future profile protected during in-memory play');
  } finally { await context.close(); }
  await checkMemory(browser,url);
};

// The same-page ritual is distinct from the existing cold-start test.
async function checkMemory(browser,url) {
  const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  context.setDefaultTimeout(7500);
  const errors=[];
  context.on('weberror',event=>errors.push(event.error().message));
  await context.addInitScript(()=>{
    let seed=711;
    Math.random=()=> (seed=seed*16807%2147483647)/2147483647;
  });
  const page=await context.newPage();
  try {
    await page.goto(url);
    await page.waitForFunction(()=>Assets.ready && !ritual.hidden);
    assert.equal(await page.isVisible('#btn-memory'),false);
    await page.tap('#btn-summon');
    await clearRoom(page);
    const remembered=await pick(page,false);
    await page.evaluate(()=>hurtPlayer(999,0));
    await page.locator('#ritual-modal').waitFor();
    const paid=await summary(page);
    const durable=await page.evaluate(()=>[localStorage.getItem('ashen.progress'),localStorage.getItem('ashen.progress.backup')]);
    await page.tap('#btn-memory');
    assert.equal(await page.locator('#memory-options button').count(),1);
    assert.equal(await page.locator('#memory-options button').getAttribute('data-relic'),remembered);
    await page.keyboard.press('Escape');
    assert.equal(await page.isVisible('#memory-modal'),false);
    await page.keyboard.press('Enter');
    await page.locator('#memory-modal').waitFor();
    await page.tap('#memory-options button');
    assert.match(await page.textContent('#btn-memory'),/✓/);
    await page.tap('#btn-memory');
    assert.equal(await page.locator('#memory-options button').getAttribute('aria-pressed'),'true');
    await page.tap('#memory-clear');
    assert.equal(await page.textContent('#btn-memory'),'Память');
    await page.tap('#btn-memory');
    await page.tap('#memory-options button');
    assert.deepEqual(await summary(page),paid);
    assert.deepEqual(await page.evaluate(()=>[localStorage.getItem('ashen.progress'),localStorage.getItem('ashen.progress.backup')]),durable);
    await checkRitualLayout(page);
    await page.tap('#btn-memory');
    if (process.env.MEMORY_SCREENSHOTS) await page.screenshot({path:process.env.MEMORY_SCREENSHOTS+'/memory-menu.png'});
    await page.tap('#memory-back');
    await page.tap('#btn-summon');
    await page.waitForFunction(()=>inPlay() && attempts.profile.started===2);
    assert.ok(await page.evaluate(()=>player.hp===100 && player.dmg===28 && !player.relics.length &&
      !Object.keys(player.ranks).length && player.weaponType==='greatsword'));
    assert.equal((await summary(page)).profile.ash,paid.profile.ash);
    await clearRoom(page);
    await interact(page,'shrine');
    await page.locator('#relic-modal').waitFor();
    const cards=await page.locator('.relic-card').evaluateAll(nodes=>nodes.map(c=>c.dataset.relic));
    assert.equal(new Set(cards).size,3);
    assert.equal(await page.locator('.relic-card.remembered').count(),1);
    assert.equal(await page.locator('.relic-card.remembered').getAttribute('data-relic'),remembered);
    assert.equal(await page.evaluate(()=>Array.from(cardsContainer.children).filter(c=>Relics.byId.get(c.dataset.relic).weapon).length),1);
    if (process.env.MEMORY_SCREENSHOTS) await page.screenshot({path:process.env.MEMORY_SCREENSHOTS+'/memory-altar.png'});
    const alternate=cards.find(id=>id!==remembered);
    await page.tap('.relic-card[data-relic="'+alternate+'"]');
    assert.ok(await page.evaluate(id=>!player.ranks[id],remembered));
    await interact(page,'portal');
    await page.waitForFunction(()=>WORLD.roomIndex===2);
    await clearRoom(page);
    await interact(page,'shrine');
    await page.locator('#relic-modal').waitFor();
    assert.equal(await page.locator('.relic-card.remembered').count(),0);
    await page.locator('.relic-card').first().tap();
    await page.evaluate(()=>hurtPlayer(999,0));
    await page.locator('#ritual-modal').waitFor();
    assert.equal(await page.textContent('#btn-memory'),'Память');
    await page.tap('#btn-memory');
    await page.tap('#memory-options button[data-relic="'+remembered+'"]');
    const afterDeath=await summary(page);
    await page.reload();
    await page.waitForFunction(()=>Assets.ready && !ritual.hidden);
    assert.equal(await page.textContent('#btn-memory'),'Память');
    assert.deepEqual(await summary(page),afterDeath);
    await page.tap('#btn-summon');
    await clearRoom(page);
    await interact(page,'shrine');
    await page.locator('#relic-modal').waitFor();
    assert.equal(await page.locator('.relic-card.remembered').count(),0);
    assert.deepEqual(errors,[]);
    console.log('OK  session memory is optional, first altar only, no save writes, cold start clears mark');
  } finally { await context.close(); }
}
