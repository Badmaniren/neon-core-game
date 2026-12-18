// Optional instrumentation of the disposable debug AVD only. Nothing here
// ships with the game. Android launches, gestures and process stops use adb.
const { _android } = require('playwright');
const assert = require('node:assert/strict');

async function observe(page, action) {
  return page.evaluate(action=>{
    if (!Assets.ready || progress.status) throw Error('Game or storage unavailable');
    if (action!=='read') {
      if (!inPlay() || WORLD.roomIndex!==1 || player.souls || player.hp!==100 || !WORLD.enemies.length)
        throw Error('Expected a clean attempt');
      // Keep Android timing independent of the software renderer. Resolve
      // kills through the same combat path as the browser accounting test.
      const targets=action==='clear' ? [...WORLD.enemies] : WORLD.enemies.slice(0,1);
      for (const e of targets) applyAnatomyDamage(e,e.hp+1,0,false,'greatsword');
      if (action==='death') {
        hurtPlayer(999,0);
        hurtPlayer(999,0);
      }
    } else if (ritual.hidden || attempts.current) throw Error('Expected a return screen');
    const raw=localStorage.getItem('ashen.progress');
    if (!raw || raw!==localStorage.getItem('ashen.progress.backup')) throw Error('Missing or inconsistent save');
    return JSON.parse(raw);
  },action);
}

async function probe(pkg,action) {
  const serial=process.env.ANDROID_SERIAL;
  assert.match(serial,/^emulator-\d+$/);
  assert.equal(pkg,'com.arseniy.neoncore');
  assert.ok(['clear','read','death'].includes(action));
  const devices=await _android.devices({omitDriverInstall:true});
  try {
    let page;
    try {
      const device=devices.find(d=>d.serial()===serial);
      if (!device) throw Error('No matching AVD');
      device.setDefaultTimeout(10000);
      const view=await device.webView({pkg});
      page=await view.page();
    } catch (error) {
      // Only attachment is optional. Never swallow a gameplay failure or
      // lose instrumentation after a successful initial attachment.
      if (action!=='clear') throw error;
      console.error('Debug WebView unavailable. Using visual restart checks only.',error.message);
      return null;
    }
    return await observe(page,action);
  } finally {
    await Promise.all(devices.map(d=>d.close()));
  }
}

if (require.main===module) {
  probe(...process.argv.slice(2)).then(data=>console.log(JSON.stringify(data))).catch(error=>{
    console.error(error);
    process.exitCode=1;
  });
}
module.exports=observe;
