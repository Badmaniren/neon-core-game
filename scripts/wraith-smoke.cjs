// Check the existing flying enemy from natural acquisition to a locked
// strike, with a real touch-stick drop. The fixture is not a new game room.
const assert=require('node:assert/strict');

module.exports=async function checkWraith(browser,url) {
  const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  const errors=[];
  context.on('weberror',e=>errors.push(e.error().message));
  context.setDefaultTimeout(7500);
  const page=await context.newPage();
  const cdp=await context.newCDPSession(page);
  const screenshot=async name=>{
    if(process.env.WRAITH_SCREENSHOTS) await page.screenshot({path:process.env.WRAITH_SCREENSHOTS+'/'+name+'.png'});
  };
  const prepare=async(type,dir)=>page.evaluate(({type,dir})=>{
    Object.assign(player,newRun());enterRoom(1);
    const surface=WORLD.FLOOR_Y-84;
    Object.assign(player,{x:600,y:surface-player.h,grounded:true,facing:dir});
    WORLD.platforms=WORLD.platforms.slice(0,3);
    WORLD.platforms.push({x:472,y:surface,w:256,h:22,type:'plat'});
    WORLD.barrels=[];WORLD.chandeliers=[];
    const e=createEnemyObj(type,player.x+dir*110,WORLD.FLOOR_Y,1);
    WORLD.enemies=[e];cam.x=cameraX();
    let ticks=0;
    while(e.state!=='windup' && ticks++<240)update(Physics.STEP);
    updateHUD();cam.x=cameraX();render();
    return {state:e.state,dir:e.facing,ticks,height:e.attackY};
  },{type,dir});
  const settle=async()=>page.evaluate(()=>{
    const e=WORLD.enemies[0];
    for(let i=0;i<150 && ['windup','strike'].includes(e.state);i++)update(Physics.STEP);
    updateHUD();render();
    return {hp:player.hp,connected:e.connected,state:e.state,height:e.attackY,y:e.y,pY:player.y};
  });
  try{
    await page.goto(url);
    await page.waitForFunction(()=>Assets.ready&&!ritual.hidden);
    await page.tap('#btn-summon');
    await page.waitForFunction(()=>inPlay());
    await page.evaluate(()=>{window.requestAnimationFrame=()=>0;});
    await page.waitForTimeout(55);
    for(const width of [844,500]) {
      await page.setViewportSize({width,height:width===844?390:240});
      const dir=width===844?1:-1;
      const ground=await prepare('warden',dir);
      assert.equal(ground.state,'windup');
      const normal=await prepare('wraith',dir);
      assert.equal(normal.state,'windup');assert.equal(normal.dir,-dir);
      assert.ok(normal.ticks<ground.ticks);
      // Sample the actual canvas renderer with an isolated indicator at a
      // fixed point. A horizontal badge occupies more pixels than the
      // standard warning diamond, and the arrow mirrors with facing.
      const shapes=await page.evaluate(()=>{
        const e=WORLD.enemies[0], x=120,y=100;
        const sample=(kind,face)=>{
          const a={...e,type:kind,facing:face,x:x-e.w/2,y:y+23};
          ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(x-28,y-18,56,36);
          Actors.signal(a);
          const {data}=ctx.getImageData(x-28,y-18,56,36);
          ctx.restore();
          const pixels=[];
          for(let i=0;i<data.length;i+=4) if(data[i+3]>160)pixels.push([i/4%56,Math.floor(i/4/56)]);
          const columns=pixels.map(p=>p[0]);
          return {width:Math.max(...columns)-Math.min(...columns)+1,pixels};
        };
        const left=sample('wraith',-1),right=sample('wraith',1),diamond=sample('warden',1);
        render();
        return {left:left.width,right:right.width,diamond:diamond.width,different:JSON.stringify(left.pixels)!==JSON.stringify(right.pixels)};
      });
      assert.ok(shapes.left>=30 && shapes.right>=30 && shapes.diamond<shapes.left && shapes.different);
      await screenshot('wraith-commit-'+width);
      const stay=await settle();
      assert.equal(stay.hp,85);
      const drop=await prepare('wraith',dir);
      const stick=await page.locator('#stick-zone').boundingBox();
      assert.ok(stick);
      const touch={x:stick.x+stick.width/2,y:stick.y+stick.height*.83,id:1};
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touch]});
      try {
        assert.ok(await page.evaluate(()=>input.y>0),'downward stick input');
        const result=await settle();
        assert.deepEqual([result.hp,result.connected,result.height],[100,false,drop.height]);
        assert.ok(result.pY>result.y+60);
        await screenshot('wraith-drop-'+width);
      } finally {await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}

      await prepare('wraith',dir);
      await page.evaluate(()=>{
        const e=WORLD.enemies[0];
        while(e.timer>.21)update(Physics.STEP);
        updateHUD();render();
      });
      assert.ok(await page.evaluate(()=>parryCue(WORLD.enemies[0])));
      assert.ok(await page.locator('#btn-parry.cue').count());
      await screenshot('wraith-parry-cue-'+width);
      await page.tap('#btn-parry');
      const parry=await settle();
      assert.deepEqual([parry.hp,parry.state],[100,'stunned']);
    }
    assert.deepEqual(errors,[]);
    console.log('OK  wraith follows elevation, directional badge, touch drop and parry on compact screen');
  } finally {await context.close();}
};
