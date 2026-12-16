// Optional browser checks. Run from repository root with Playwright installed.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');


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
      const fits = id => {
        const m = document.getElementById(id);
        if (m.scrollHeight > innerHeight + 1 || m.scrollWidth > innerWidth + 1) failures.push(id + ' overflow');
      };
      player.relics = RELIC_POOL.map(rel => rel.name);
      updateHUD();
      pauseGame(true);
      fits('pause-modal');
      pauseGame(false);
      openRelicModal();
      // Stress the most verbose descriptions instead of relying on a random draw.
      const longest = RELIC_POOL.slice().sort((a,b) => b.desc.length - a.desc.length);
      for (let i=0; i<3; i++) cardsContainer.children[i].querySelector('p').textContent = longest[i].desc;
      fits('relic-modal');
      cardsContainer.children[0].click();
      return failures;
    });
    assert.deepEqual(errors, [], width + '×' + height + ' ' + errors.join(', '));
  }
  console.log('OK  seven mobile/tablet layouts, button hit testing and dialog bounds');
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
  await page.tap('#btn-retry');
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
    await page.waitForFunction(() => Assets.ready && player.coyoteTimer > 0);
    assert.ok(await page.evaluate(() => ctx.getImageData(W/2, H/2, 1, 1).data[3] === 255));
    await page.evaluate(() => { WORLD.enemies = []; });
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
    await page.tap('#btn-dash');
    await page.waitForFunction(() => player.dashTimer > 0);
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
    await page.evaluate(() => {
      // The preceding jump and dash can land on a one-way surface, safely
      // above a ground wave. Put the lethal fixture on the actual floor.
      Object.assign(player, {hp: 1, invuln: 0, x: 120, y: WORLD.FLOOR_Y - player.h, vx: 0, vy: 0});
      WORLD.shockwaves = Array.from({ length: 3 }, () => ({ x: player.x + 16, vx: 90, life: 1 }));
    });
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
    await checkSound(page);
    await checkLayouts(page);
    await checkRecovery(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
}
smoke().catch(error => { console.error(error); process.exitCode = 1; });
