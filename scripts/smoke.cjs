// Optional browser checks. Run from repository root with Playwright installed.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

async function checkGestures(page, touch, center) {
  const stick=await center(11,'#stick-zone',42);
  const reverse={...stick,x:stick.x-84};
  const jump=await center(12,'#btn-jmp');
  const slash=await center(13,'#btn-atk');
  const dash=await center(14,'#btn-dash');
  async function reset() {
    await page.evaluate(()=>{
      enterRoom(1);
      player.x=700;
      WORLD.enemies=[];
      WORLD.barrels=[];
      WORLD.platforms=WORLD.platforms.slice(0,3);
    });
    await page.waitForFunction(()=>player.coyoteTimer>0);
  }
  await reset();
  await touch('touchStart',stick);
  await touch('touchStart',stick,slash);
  await page.waitForFunction(()=>player.comboStep===1 && input.x>0);
  await touch('touchMove',reverse,slash);
  await touch('touchEnd',slash);
  await page.waitForFunction(()=>input.x<0 && player.facing===-1 && player.vx<0);
  await touch('touchEnd');

  await reset();
  await touch('touchStart',stick);
  await touch('touchStart',stick,jump);
  await page.waitForFunction(()=>player.vy<0 && input.x>0);
  await touch('touchStart',stick,jump,slash);
  await page.waitForFunction(()=>player.atkCd>0 && !player.grounded && input.jumpHeld);
  // Lift only the middle finger and drag the other action off the button.
  await touch('touchEnd',jump);
  await touch('touchMove',stick,{...slash,x:slash.x-190});
  assert.ok(await page.evaluate(()=>input.x>0 && !input.jumpHeld &&
    document.getElementById('btn-atk').classList.contains('pressed')));
  await touch('touchCancel');
  assert.ok(await page.evaluate(()=>!input.x && !input.jumpHeld && !document.querySelector('.pressed')));

  await reset();
  await touch('touchStart',jump);
  await page.waitForFunction(()=>player.vy<0);
  await touch('touchStart',jump,dash);
  await page.waitForFunction(()=>player.airDash && player.dodgeWindow>0);
  await touch('touchEnd');

  await reset();
  await touch('touchStart',reverse);
  await touch('touchStart',reverse,dash);
  await page.waitForFunction(()=>player.vx<0 && player.dashTimer>0 && !player.airDash &&
    document.getElementById('btn-dash').classList.contains('evading'));
  await touch('touchEnd',dash);
  assert.ok(await page.evaluate(()=>input.x<0));
  // Simulate the events a WebView sends when the activity is backgrounded.
  // Check that both input ownership and the simulation return to a safe state.
  await page.evaluate(()=>{
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
  });
  await touch('touchEnd');
  const t=await page.evaluate(()=>simulationTime);
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  assert.ok(await page.evaluate(t=>paused && simulationTime===t && !input.x &&
    !input.dashBuffer && !input.parryBuffer,t));
  await page.tap('#btn-resume');
  await page.waitForFunction(()=>player.dashCd<=0 && player.vx===0);
  await touch('touchStart',stick);
  await page.waitForFunction(()=>input.x>0 && player.vx>0);
  await touch('touchEnd');
  console.log('OK  three fingers, run/attack/turn, jump/attack, air and ground dodge, background and return');
}

async function checkFlashMasks(page) {
  const result=await page.evaluate(()=>{
    enterRoom(1);
    const masks=new Set();
    const draw=ctx.drawImage;
    ctx.drawImage=function(image,...rest) {
      if (image instanceof HTMLCanvasElement) masks.add(image);
      return draw.call(this,image,...rest);
    };
    ctx.save();
    try {
      ctx.translate(0,-95);
      const e=createEnemyObj('stalker',200,WORLD.FLOOR_Y,1,100);
      Object.assign(e,{grounded:true,vx:150,flashTimer:.1,stepPhase:0});
      const sample=()=>{
        ctx.clearRect(90,240,240,220);
        Actors.enemy(e);
        return ctx.getImageData(90,145,240,220).data;
      };
      const first=sample();
      e.flashTimer=0;
      const plain=sample();
      e.flashTimer=.1;
      // Force eviction across different sprite sizes, poses and colours.
      for (const type of ['stalker','wraith','warden','boss']) {
        const other=createEnemyObj(type,200,WORLD.FLOOR_Y,1,100);
        Object.assign(other,{grounded:true,vx:150,flashTimer:.1});
        for(let i=0;i<16;i++) {
          other.stepPhase=i*Math.PI/8;
          Actors.enemy(other);
          Object.assign(other,{state:'windup',timer:i/16,atkDuration:1});
          Actors.enemy(other);
          other.state='chase';
        }
      }
      const repeated=sample();
      return {visible:first.some((v,i)=>plain[i]!==v),same:first.every((v,i)=>repeated[i]===v),
        canvases:masks.size,bytes:Array.from(masks,c=>c.width*c.height*4).reduce((a,b)=>a+b,0)};
    } finally {
      ctx.restore();
      ctx.drawImage=draw;
      render();
    }
  });
  assert.ok(result.visible && result.same && result.canvases>0 && result.canvases<=24 &&
    result.bytes<1024*1024,JSON.stringify(result));
  console.log('OK  hit flash survives repeated mask eviction within the canvas budget');
}

async function checkDefeat(page) {
  for (const reducedMotion of ['no-preference','reduce']) {
    await page.emulateMedia({reducedMotion});
    const result=await page.evaluate(()=>{
      enterRoom(3);
      WORLD.enemies=[];
      player.y-=88;
      player.grounded=false;
      const feet=[],draw=Actors.fallen;
      Actors.fallen=(...args)=>{ feet.push(args[1]); draw(...args); };
      try {
        hurtPlayer(500,0);
        render();
        // Advance the death animation while simulation time is frozen.
        transition.age=26*Physics.STEP;
        render();
        const before=feet.length;
        const drop=feet.at(-1)-feet[0];
        for(let i=0;i<4 && ritual.hidden;i++) advanceFrame(prev+100);
        if (ritual.hidden || player.hp>0) throw Error('automatic restart');
        const atReturn=feet.length;
        summon.click();
        input.jumpBuffer=.14;
        update(Physics.STEP);
        render();
        return {before,after:feet.length,atReturn,drop,
          jumping:player.vy<0 && player.hp===100 && WORLD.roomIndex===1};
      } finally {
        Actors.fallen=draw;
        enterRoom(1);
      }
    });
    assert.equal(result.before,reducedMotion==='reduce'?0:2);
    if (result.before) assert.equal(result.drop,88);
    assert.equal(result.after,result.atReturn);
    assert.ok(result.jumping);
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  console.log('OK  airborne defeat, immediate jump after restart, reduced motion');
}

async function checkLayouts(page) {
  const screens = [[568,320], [640,360], [844,390], [932,430], [1024,768], [320,568], [390,844]];
  for (const [width, height] of screens) {
    await page.setViewportSize({width, height});
    const errors = await page.evaluate(() => {
      resize();
      enterRoom(3);
      interaction = 'portal';
      updateHUD();
      render();
      const failures = [];
      const box = id => document.getElementById(id).getBoundingClientRect();
      const overlaps = (a,b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      if (overlaps(box('boss'), box('room-name')) || overlaps(box('boss'), box('hp-txt'))) {
        failures.push('overlapping boss health');
      }
      if (Math.abs(box('game').width / box('game').height - W / H) > .004) failures.push('stretched canvas');
      for (const id of ['btn-atk','btn-dash','btn-jmp','btn-parry','btn-use','btn-pause','stick-zone']) {
        const r = box(id);
        const hit = document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
        if (r.width < 41 || r.height < 41 || !hit || !hit.closest('#' + id)) failures.push('bad hit area ' + id);
      }
      const actions=['btn-atk','btn-dash','btn-jmp','btn-parry','btn-use'].map(box);
      for (const [i,a] of actions.entries()) for (const b of actions.slice(i+1)) {
        const d=Math.hypot(a.x+a.width/2-b.x-b.width/2,a.y+a.height/2-b.y-b.height/2);
        if (d<(a.width+b.width)/2) failures.push('touch targets intersect');
      }
      function checkCorners() {
        enterRoom(3);
        // A pressed button can fade, a thumb cannot. The resting body
        // must clear both control groups even at the arena boundaries.
        const view=box('game');
        const left=box('stick-zone').right, right=box('btn-dash').left;
        const clear=scroll=> {
          const x=view.left+(player.x-scroll)*view.width/W;
          return x>=left && x+player.w*view.width/W<=right;
        };
        for (const d of [0,4,30,55,90,130]) {
          for (const x of [d,WORLD.roomWidth-player.w-d]) {
            player.x=x;
            if (!clear(cameraX())) failures.push('hero under thumb at '+x);
            if (-cameraX()>STONE.edge[2] || cameraX()+W-WORLD.roomWidth>STONE.edge[2]) {
              failures.push('view beyond end wall');
            }
          }
        }
        // Check the actual following camera during a run and a late roll.
        for (const dir of [-1,1]) for (const roll of [false,true]) {
          enterRoom(3);
          WORLD.enemies = [];
          WORLD.barrels = [];
          const end=dir<0 ? 0 : WORLD.roomWidth-player.w;
          player.x=end-320*dir;
          input.x=dir;
          cam.x=cameraX();
          for (let tick=0;tick<160;tick++) {
            if (roll && tick===88) input.dashPressed=true;
            update(Physics.STEP);
            if (!clear(cam.x)) {
              failures.push('hero crossed controls on tick '+tick+' toward '+dir);
              break;
            }
          }
          if (player.x!==end) failures.push('missed arena boundary '+end);
        }
      }
      if (innerWidth>innerHeight) {
        checkCorners();
        const style=document.getElementById('hud').style;
        const insets=['--safe-area-inset-left','--safe-area-inset-right'];
        for (const prop of insets) style.setProperty(prop,'10vh');
        resize();
        checkCorners();
        for (const prop of insets) style.removeProperty(prop);
        resize();
      }
      const fits = id => {
        const m = document.getElementById(id);
        if (m.scrollHeight > innerHeight + 1 || m.scrollWidth > innerWidth + 1) failures.push(id + ' overflow');
      };
      Object.assign(player,newRun());
      enterRoom(1);
      for (const id of ['daggers','daggers','daggers','daggers','daggers','vamp','lantern','shock','frost','bell','spur','aegis','cleaver']) {
        Relics.byId.get(id).apply(player);
      }
      updateHUD();
      pauseGame(true);
      fits('pause-modal');
      const resume=box('btn-resume');
      if (document.elementFromPoint(resume.x+resume.width/2,resume.y+resume.height/2)?.closest('button')?.id!=='btn-resume') {
        failures.push('resume blocked');
      }
      pauseGame(false);
      openRelicModal();
      // Exercise two-line previews and a replacement that breaks an active link.
      cardsContainer.innerHTML='';
      ['daggers','star','hammer'].forEach((id,i) =>
        cardsContainer.appendChild(hud.relicCard(Relics.byId.get(id), i)));
      fits('relic-modal');
      for (const card of cardsContainer.children) {
        const r=card.getBoundingClientRect();
        if (card.scrollWidth>r.width+1 || r.top<0 || r.bottom>innerHeight ||
            overlaps(box('altar-book'),r)) failures.push('bad card ' + card.dataset.relic);
      }
      document.getElementById('altar-book').click();
      fits('book-modal');
      const list=document.getElementById('book-content');
      if (list.scrollWidth>list.clientWidth+1 || list.clientHeight<155) failures.push('book viewport');
      if (list.querySelectorAll('.possible').length !== 3) failures.push('missing link previews');
      const lost=list.querySelector('[data-link="chord"] .lost')?.textContent;
      if (!lost?.includes('Клинки Ворона') || !lost.includes('Молот Титана')) failures.push('wrong link warning');
      document.getElementById('book-items').click();
      const offers=Array.from(list.querySelectorAll('[data-offer]'),item=>item.dataset.offer);
      if (offers.join()!=='daggers,star,hammer' || list.scrollWidth>list.clientWidth+1) failures.push('book offers');
      const repeat=list.querySelector('[data-offer="daggers"]')?.textContent;
      if (!repeat?.includes('×5 → ×6') || !repeat.includes('90% → 100%')) failures.push('repeat preview');
      RelicBook.close();
      enterRoom(1);
      return failures;
    });
    assert.deepEqual(errors, [], width + '×' + height + ' ' + errors.join(', '));
  }
  console.log('OK  seven mobile/tablet layouts, button hit testing and dialog bounds');
}

async function checkBook(page, touch) {
  await page.tap('#btn-pause');
  await page.tap('#pause-book');
  const list = page.locator('#book-content');
  assert.equal(await list.locator('.item').count(), 12);
  await page.tap('#book-links');
  assert.equal(await list.locator('.pair').count(), 13);
  const box=await list.boundingBox();
  const at = dy => ({id: 4, x: box.x+box.width*.4, y: box.y+box.height*dy});
  await touch('touchStart', at(.87));
  for (const y of [.74, .58, .42, .23]) await touch('touchMove', at(y));
  await touch('touchEnd');
  await page.waitForFunction(() => document.getElementById('book-content').scrollTop > 40);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => paused && !RelicBook.shown && input.y===0), true);
  await page.tap('#btn-resume');
  await page.evaluate(() => {
    enterRoom(1);
    WORLD.enemies=[];
    Relics.byId.get('bell').apply(player);
    player.x=WORLD.shrine.x;
  });
  await page.tap('#btn-use');
  const cards=page.locator('.relic-card');
  // A pointer press only queues use. The next simulation tick opens the altar.
  await cards.nth(2).waitFor({state:'visible'});
  const offer=await cards.allTextContents();
  assert.equal(offer.length,3);
  await page.tap('#altar-book');
  assert.ok(await list.locator('.possible').count()>0);
  await page.keyboard.press('1');
  await page.evaluate(() => cardsContainer.children[0].click());
  assert.equal(await page.evaluate(() => pausedForModal && RelicBook.shown && !WORLD.shrine.used), true);
  await page.tap('#book-items');
  assert.deepEqual(await list.locator('[data-offer]').evaluateAll(items=>items.map(el=>el.dataset.offer)),
    await cards.evaluateAll(items=>items.map(el=>el.dataset.relic)));
  await page.tap('#book-back');
  assert.deepEqual(await cards.allTextContents(),offer);
  await page.locator('.relic-card.linked').first().tap();
  assert.ok(await page.evaluate(() => WORLD.shrine.used && player.relics.length===2 &&
    Object.keys(player.links).length>0 && !document.getElementById('unlock').hidden));
  console.log('OK  touch-scroll, book back, frozen altar offer and link activation');
}

async function checkSound(page) {
  await page.waitForFunction(() => sfx.ctx?.state === 'running');
  await page.tap('#btn-pause');
  for (const id of ['toggle-sound', 'toggle-shake']) {
    await page.tap('#' + id);
    assert.equal(await page.getAttribute('#' + id, 'aria-pressed'), 'false');
  }
  await page.reload();
  await page.waitForFunction(() => Assets.ready);
  assert.equal(await page.evaluate(() => feedback.values.sound || feedback.values.shake), false);
  await page.tap('#btn-summon');
  await page.tap('#btn-pause');
  await page.tap('#toggle-sound');
  await page.tap('#toggle-shake');
  await page.tap('#btn-resume');
  // Render a real Web Audio buffer and check that it is finite and unclipped.
  const peaks = await page.evaluate(async () => {
    const offline = new OfflineAudioContext(1, 48000, 24000);
    const test = new AudioEngine();
    test.connect(offline);
    // Schedule directly on the offline timeline (it starts suspended).
    test.ring(0, 932, .21, .89);
    test.air(.15, 2400, 235, .3, .39, .086);
    test.tone(.32, 212, 48, .4, .37);
    const buffer = await offline.startRendering();
    let peak = 0;
    for (const n of buffer.getChannelData(0)) peak = Math.max(peak, Math.abs(n));
    return peak;
  });
  assert.ok(peaks > .03 && peaks < 1);
  console.log('OK  gesture, saved sound and shake settings, offline audio render');
}

async function checkRecovery(page) {
  await page.addInitScript(() => {
    window.AudioContext = class { constructor() { throw Error('Audio disabled'); } };
    Object.defineProperty(window, 'localStorage', {get() { throw Error('Storage disabled'); }});
  });
  const file = '**/src/actors.png';
  await page.route(file, route => route.abort());
  await page.reload();
  await page.locator('#btn-retry').waitFor({state: 'visible'});
  await page.keyboard.press('j');
  assert.ok(await page.evaluate(() => !Assets.ready && simulationTime === 0 && !input.atkPressed));
  await page.unroute(file);
  // The retry button navigates. Assets may finish before game.js has
  // defined its clock in the replacement document.
  await Promise.all([page.waitForEvent('load'),page.tap('#btn-retry')]);
  await page.tap('#btn-summon');
  await page.waitForFunction(() => Assets.ready && simulationTime > 0);
  await page.tap('#btn-atk');
  await page.waitForFunction(() => player.atkCd > 0 && sfx.unavailable);
  console.log('OK  asset error pauses simulation, retry recovers with audio/storage unavailable');
}

async function smoke() {
  const root = process.cwd();
  const files = new Map([['.html', 'text/html'], ['.css', 'text/css'], ['.js', 'text/javascript'],
    ['.png', 'image/png'], ['.woff2', 'font/woff2'], ['.svg', 'image/svg+xml']]);
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + req.url.split('?')[0]);
    const type = files.get(path.extname(file));
    if (!type || !fs.existsSync(file) || !(file === path.join(root, 'index.html') || file.startsWith(path.join(root, 'src') + path.sep))) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader('Content-Type', type);
    fs.createReadStream(file).pipe(res);
  }).listen(0, '127.0.0.1').unref();
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', error => { if (errors.length < 5) errors.push(error.message); });
    page.setDefaultTimeout(6000);
    await page.goto('http://127.0.0.1:' + server.address().port + '/index.html');
    await page.tap('#btn-summon');
    await page.waitForFunction(() => Assets.ready && player.coyoteTimer > 0);
    assert.ok(await page.evaluate(() => ctx.getImageData(W/2, H/2, 1, 1).data[3] === 255));
    await page.evaluate(() => {
      WORLD.enemies=[];
      // A randomly placed column can stop the test dash on its first tick.
      // Give the gesture fixture the same clear runway as checkGestures.
      WORLD.platforms=WORLD.platforms.slice(0,3);
    });
    const session = await page.context().newCDPSession(page);
    const touch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    const center = async (id, selector, dx = 0) => {
      const { x, y, width, height } = await page.locator(selector).boundingBox();
      return { id, x: x + width / 2 + dx, y: y + height / 2 };
    };
    const stick = await center(1, '#stick-zone', 42);
    const jump = await center(2, '#btn-jmp');
    await touch('touchStart', stick);
    await touch('touchStart', stick, jump);
    await page.waitForFunction(() => player.vy < 0 && player.vx > 0 && input.jumpHeld);
    await touch('touchMove', stick, { ...jump, x: jump.x - 160 });
    assert.ok(await page.evaluate(() => input.jumpHeld && input.x > 0));
    await touch('touchCancel');
    await page.waitForFunction(() => !input.jumpHeld && input.x === 0);
    console.log('OK  simultaneous stick + jump, finger drift and touchCancel');
    await Promise.all([page.waitForFunction(() => player.dashTimer > 0),page.tap('#btn-dash')]);
    await page.tap('#btn-pause');
    await page.locator('#pause-modal').waitFor({ state: 'visible' });
    const time = await page.evaluate(() => simulationTime);
    await page.keyboard.press('j');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    assert.equal(await page.evaluate(() => simulationTime), time);
    await page.tap('#btn-resume');
    await page.waitForFunction(() => player.dashTimer <= 0 && player.grounded);
    assert.equal(await page.evaluate(() => player.atkCd), 0);
    console.log('OK  pause, resume, no hidden attack');
    await checkGestures(page, touch, center);
    await page.evaluate(() => {
      // The preceding jump and dash can land on a one-way surface, safely
      // above a ground wave. Put the lethal fixture on the actual floor.
      Object.assign(player, {hp: 1, invuln: 0, x: 120, y: WORLD.FLOOR_Y - player.h, vx: 0, vy: 0});
      WORLD.shockwaves = Array.from({ length: 3 }, () => ({ x: player.x + 16, vx: 90, life: 1 }));
    });
    await page.locator('#ritual-modal').waitFor({state:'visible'});
    assert.ok(await page.evaluate(()=>player.hp===0 && attempts.profile.deaths===1));
    await page.tap('#btn-summon');
    await page.waitForFunction(() => player.hp === 100 && WORLD.shockwaves.length === 0);
    await page.evaluate(() => { WORLD.enemies = []; player.x = WORLD.shrine.x; });
    await page.tap('#btn-use');
    await page.locator('.relic-card').first().tap();
    await page.waitForFunction(() => player.relics.length === 1);
    await page.evaluate(() => { player.x = WORLD.portal.x; });
    await page.waitForFunction(() => document.getElementById('btn-use').style.display === 'flex');
    await page.tap('#btn-use');
    await page.waitForFunction(() => WORLD.roomIndex === 2);
    assert.equal(await page.evaluate(() => player.relics.length), 1);
    console.log('OK  death, altar, room change with relic');
    await checkDefeat(page);
    await page.evaluate(() => {
      enterRoom(3);
      WORLD.enemies[0].x = 310;
      for (const weapon of ['greatsword', 'hammer', 'daggers']) {
        player.weaponType = weapon;
        for (let i = 0; i < 3; i++) {
          startAttackSwing();
          for (let j = 0; j < 10; j++) {
            player.atkTimer = player.atkDuration * (1 - j / 10);
            render();
          }
        }
      }
    });
    console.log('OK  boss room and all attack animations');
    await checkFlashMasks(page);
    await checkSound(page);
    await checkBook(page, touch);
    await checkLayouts(page);
    await require('./ritual-smoke.cjs')(browser,page.url());
    await require('./combat-style-smoke.cjs')(browser,page.url());
    await require('./wraith-smoke.cjs')(browser,page.url());
    await require('./moon-vault-smoke.cjs')(browser,page.url());
    await require('./android-fixture-smoke.cjs')(browser,page.url());
    await checkRecovery(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
}
smoke().catch(error => { console.error(error); process.exitCode = 1; });
