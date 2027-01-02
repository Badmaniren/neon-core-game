// Run the real Android debug probe against the game in Chromium. This
// verifies the fixture without trusting a random idle spawn or the AVD.
const assert=require('node:assert/strict');
const observe=require('./android-profile.cjs');
module.exports=async function checkAndroidFixture(browser,url){
  const context=await browser.newContext({viewport:{width:1000,height:480},isMobile:true,hasTouch:true});
  const page=await context.newPage();
  const ready=()=>page.waitForFunction(()=>Assets.ready&&!ritual.hidden);
  async function summon(){
    await page.tap('#btn-summon');
    await page.waitForFunction(()=>inPlay());
    await page.evaluate(()=>{window.requestAnimationFrame=()=>0;});
    await page.waitForTimeout(55);
    // More idle time than a normal foreground check. Advance genuine
    // simulation ticks, no forced HP or cleared enemies.
    await page.evaluate(()=>{for(let i=0;i<2400;i++)update(Physics.STEP);updateHUD();render();});
    assert.equal(await page.evaluate(()=>player.hp),100);
  }
  try{
    await page.goto(url);await ready();
    const initial=await page.evaluate(()=>localStorage.getItem('ashen.progress'));
    assert.equal(await observe(page,'seed-optional'),true);
    assert.equal(await page.evaluate(()=>localStorage.getItem('ashen.progress')),initial);
    await summon();
    const active=await observe(page,'clear');
    assert.ok(active.checkpoint.ash>0 && active.checkpoint.clearedRoom===1);
    await page.reload();await ready();
    const interrupted=await observe(page,'read');
    assert.equal(interrupted.profile.ash,active.checkpoint.ash);
    assert.equal(await observe(page,'seed'),true);
    await summon();
    const dead=await observe(page,'death');
    assert.equal(dead.profile.deaths,1);
    assert.ok(dead.profile.ash>interrupted.profile.ash);
    await page.reload();await ready();
    assert.deepEqual(await observe(page,'read'),dead);
    console.log('OK  deterministic Android debug profile fixture survives idle, interruption and death');
  }finally{await context.close();}
};
