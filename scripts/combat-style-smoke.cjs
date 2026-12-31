// Real mobile controls and fixed simulation steps: reproducible timing and
// an identical encounter, independent of renderer or room-generator RNG.
const assert=require('node:assert/strict');

module.exports=async function checkCombatStyles(browser,url) {
  const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  const errors=[];
  context.on('weberror',e=>errors.push(e.error().message));
  context.setDefaultTimeout(7500);
  const page=await context.newPage();
  const step=async n=>page.evaluate(n=>{
    for(let i=0;i<n;i++) update(Physics.STEP);
    updateHUD();render();
  },n);
  const screenshot=async name=>{
    if(process.env.COMBAT_SCREENSHOTS) await page.screenshot({path:process.env.COMBAT_SCREENSHOTS+'/'+name+'.png'});
  };
  const prepare=async relic=>page.evaluate(relic=>{
    Object.assign(player,newRun());
    enterRoom(1);
    Object.assign(player,{x:600,y:WORLD.FLOOR_Y-player.h,grounded:true,facing:1});
    WORLD.platforms=WORLD.platforms.slice(0,3);
    WORLD.chandeliers=[];WORLD.barrels=[];
    if(relic) Relics.byId.get(relic).apply(player);
    const a=createEnemyObj('warden',player.x+45,WORLD.FLOOR_Y,1);
    const b=createEnemyObj('stalker',player.x-48,WORLD.FLOOR_Y,1);
    Object.assign(a,{state:'windup',timer:.04,atkDuration:.55,facing:-1});
    Object.assign(b,{state:'windup',timer:.56,atkDuration:.42,facing:1});
    WORLD.enemies=[a,b];cam.x=cameraX();updateHUD();render();
  },relic);
  try{
    await page.goto(url);
    await page.waitForFunction(()=>Assets.ready && !ritual.hidden);
    await page.tap('#btn-summon');
    await page.waitForFunction(()=>inPlay());
    await page.evaluate(()=>{window.requestAnimationFrame=()=>0;});
    await page.waitForTimeout(55); // let the already queued frame finish
    await prepare('aegis');
    await page.tap('#btn-parry');
    await step(6);
    assert.equal(await page.evaluate(()=>player.ward),14);
    assert.equal(await page.locator('#ward-count').textContent(),'+14');
    await screenshot('guard-parry');
    await step(89);
    assert.deepEqual(await page.evaluate(()=>[player.hp,player.ward]),[99,0]);
    await screenshot('guard-absorbed');

    await prepare('spur');
    await page.tap('#btn-dash');
    await step(29);
    assert.ok(await page.isVisible('#ignite-cue'));
    assert.equal(await page.locator('#btn-atk').getAttribute('aria-label'),'Удар: огненный заряд');
    await screenshot('fire-primed');
    await page.keyboard.down('a');
    await step(17);
    await page.keyboard.up('a');
    await page.tap('#btn-atk');
    await step(20);
    assert.ok(await page.evaluate(()=>WORLD.enemies[0].burning && player.hp===100));
    assert.equal(await page.isVisible('#ignite-cue'),false);
    await screenshot('fire-hit');

    // Compact landscape: charge in a quiet room; check that the cue is
    // inside the control, isn't attenuated by crowded actors and can't
    // intercept a hit. The percentage follows simulation, not wall time.
    await page.setViewportSize({width:500,height:240});
    await prepare('spur');
    await page.evaluate(()=>{WORLD.enemies=[];});
    const bounds=await page.locator('#btn-atk').boundingBox();
    await page.tap('#btn-dash');
    await step(29);
    const initial=await page.evaluate(()=>({
      t:player.igniteWindow,
      meter:document.getElementById('ignite-fill').style.transform
    }));
    assert.ok(initial.t>1.3);
    await step(72);
    const compact=await page.evaluate(()=>{
      const button=document.getElementById('btn-atk');
      const box=button.getBoundingClientRect();
      const cue=document.getElementById('ignite-cue');
      const bar=cue.querySelector('.ignite-track').getBoundingClientRect();
      const glyph=cue.querySelector('svg').getBoundingClientRect();
      document.getElementById('buttons').classList.add('crowded');
      return {visible:!cue.hidden,bar:bar.height,glyph:glyph.width,
        inside:[bar,glyph].every(r=>r.left>=box.left && r.right<=box.right && r.top>=box.top && r.bottom<=box.bottom),
        hit:document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)===button,
        opacity:getComputedStyle(button).opacity,
        meter:document.getElementById('ignite-fill').style.transform};
    });
    assert.ok(compact.visible && compact.inside && compact.hit && compact.bar>=3 && compact.glyph>=9);
    assert.equal(compact.opacity,'1');
    assert.notEqual(compact.meter,initial.meter);
    assert.deepEqual(await page.locator('#btn-atk').boundingBox(),bounds);
    await screenshot('fire-compact');
    await page.tap('#btn-pause');
    const frozen=await page.evaluate(()=>player.igniteWindow);
    await step(30);
    assert.equal(await page.evaluate(()=>player.igniteWindow),frozen);
    await page.tap('#btn-resume');
    await page.tap('#btn-atk'); // whiff: the charge is still available
    await step(20);
    assert.ok(await page.isVisible('#ignite-cue'));
    await step(120);
    assert.equal(await page.isVisible('#ignite-cue'),false);
    assert.equal(await page.locator('#btn-atk').getAttribute('aria-label'),'Удар');
    assert.deepEqual(errors,[]);
    console.log('OK  fixed pincer encounter, ward absorption, ignition, compact timer and pause/expiry');
  } finally { await context.close(); }
};
