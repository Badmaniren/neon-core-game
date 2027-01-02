// Production room generation, not a custom combat arena. Start at an
// existing balcony (route coverage is separate), preserve all enemies.
const assert=require('node:assert/strict');
module.exports=async function checkMoonVault(browser,url) {
  const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  const errors=[];
  context.on('weberror',e=>errors.push(e.error().message));
  context.setDefaultTimeout(7500);
  const page=await context.newPage();
  const cdp=await context.newCDPSession(page);
  const screenshot=async name=>{
    if(process.env.MOON_SCREENSHOTS)await page.screenshot({path:process.env.MOON_SCREENSHOTS+'/'+name+'.png'});
  };
  const prepare=async(seed,dir)=>page.evaluate(({seed,dir})=>{
    Object.assign(player,newRun());
    const random=Math.random;
    Math.random=()=> (seed=seed*16807%2147483647)/2147483647;
    try{enterRoom(2);}finally{Math.random=random;}
    const balcony=WORLD.platforms.find(p=>p.type==='plat'&&p.w===192&&p.x>WORLD.shrine.x);
    const e=WORLD.enemies.find(e=>e.type==='wraith'&&e.y+e.h===balcony?.y&&
      e.x>=balcony.x&&e.x+e.w<=balcony.x+balcony.w);
    if(!e)throw Error('featured ghost missing');
    // Stage at the generated ledge, without changing an enemy or terrain.
    Object.assign(player,{x:e.x-dir*56,y:balcony.y-player.h,grounded:true,facing:dir});
    const index=WORLD.enemies.indexOf(e);
    for(let i=0;i<150&&e.state!=='windup';i++)update(Physics.STEP);
    cam.x=cameraX();updateHUD();render();
    return {index,state:e.state,dir:e.facing,hp:player.hp,height:e.attackY,
      size:WORLD.enemies.length,floor:WORLD.FLOOR_Y};
  },{seed,dir});
  const settle=async(i)=>page.evaluate(i=>{
    const e=WORLD.enemies[i];
    for(let t=0;t<150&&['strike','windup'].includes(e.state);t++)update(Physics.STEP);
    updateHUD();render();
    return {hp:player.hp,state:e.state,connected:e.connected,feet:player.y+player.h,locked:e.attackY};
  },i);
  try{
    await page.goto(url);
    await page.waitForFunction(()=>Assets.ready&&!ritual.hidden);
    await page.tap('#btn-summon');
    await page.waitForFunction(()=>inPlay());
    await page.evaluate(()=>{window.requestAnimationFrame=()=>0;});
    await page.waitForTimeout(55);
    for(const [seed,dir,width] of [[235165,1,844],[329231,-1,500]]) {
      await page.setViewportSize({width,height:width===844?390:240});
      const a=await prepare(seed,dir);
      assert.deepEqual([a.state,a.dir,a.hp],['windup',-dir,100]);
      assert.ok(a.size>=5);
      await screenshot('moon-commit-'+width);
      assert.equal((await settle(a.index)).hp,82);
      const b=await prepare(seed,dir);
      const box=await page.locator('#stick-zone').boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{
        x:box.x+box.width/2,y:box.y+box.height*.83,id:1
      }]});
      try {
        assert.ok(await page.evaluate(()=>input.y>0));
        const drop=await settle(b.index);
        assert.deepEqual([drop.hp,drop.connected,drop.feet,drop.locked],[100,false,b.floor,b.height]);
        await screenshot('moon-drop-'+width);
      }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
      const c=await prepare(seed,dir);
      await page.evaluate(i=>{
        const e=WORLD.enemies[i];
        while(e.state==='windup'&&e.timer>.21)update(Physics.STEP);
        updateHUD();render();
      },c.index);
      assert.ok(await page.locator('#btn-parry.cue').count());
      await page.tap('#btn-parry');
      const parry=await settle(c.index);
      assert.deepEqual([parry.hp,parry.state],[100,'stunned']);
      // Verify that a cleared generated room still pays each enemy once
      // and opens the actual gate; lethal fixture is accounting, not play.
      const cleared=await page.evaluate(()=>{
        const enemies=[...WORLD.enemies],old=player.souls;
        for(const e of enemies) {
          applyAnatomyDamage(e,e.hp+1,0,false,'greatsword');
          finishEnemy(e,0,'greatsword');
        }
        for(let t=0;t<60&&WORLD.enemies.length;t++)update(Physics.STEP);
        updateHUD();render();
        return {left:WORLD.enemies.length,paid:player.souls-old,expected:enemies.reduce((sum,e)=>sum+(e.type==='warden'?25:12),0)};
      });
      assert.deepEqual(cleared,{left:0,paid:cleared.expected,expected:cleared.expected});
      await page.evaluate(()=>{
        player.x=WORLD.portal.x-player.w/2;player.y=WORLD.portal.y-player.h;
        player.vx=player.vy=0;
        for(let t=0;t<30&&interaction!=='portal';t++)update(Physics.STEP);
        updateHUD();render();
      });
      assert.equal(await page.evaluate(()=>interaction),'portal');
      await page.tap('#btn-use');
      await page.evaluate(()=>{
        update(Physics.STEP);
        if(transition?.kind==='door')enterRoom(transition.room);
        updateHUD();render();
      });
      assert.equal(await page.evaluate(()=>WORLD.roomIndex),3);
      assert.equal(await page.evaluate(()=>WORLD.enemies[0].type),'boss');
    }
    assert.deepEqual(errors,[]);
    console.log('OK  generated Moon Vault, mirrored balcony choices, room rewards and boss gate');
  } finally {await context.close();}
};
