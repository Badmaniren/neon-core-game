// Optional browser checks. Run from repository root with Playwright installed.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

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
    await page.waitForFunction(() => player.coyoteTimer > 0);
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
      player.hp = 1;
      player.invuln = 0;
      WORLD.shockwaves = Array.from({ length: 3 }, () => ({ x: player.x + 16, vx: player.vx, life: 1 }));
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
    assert.deepEqual(errors, []);
    console.log('OK  boss room and all attack animations');
  } finally {
    await browser.close();
    server.close();
  }
}
smoke().catch(error => { console.error(error); process.exitCode = 1; });
