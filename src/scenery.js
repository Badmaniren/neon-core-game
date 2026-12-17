// Background layers are immutable. Only the camera offsets, cinders,
// flicker and interactive objects change at runtime.
const Scene = (() => {
  const { sin, cos, round, floor, min, max, abs } = Math;
  const images = Assets.images;

  function lightTexture(color) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const light = g.createRadialGradient(64,64,0,64,64,64);
    light.addColorStop(0, color+'b8');
    light.addColorStop(.23, color+'5a');
    light.addColorStop(.57, color+'1c');
    light.addColorStop(1, color+'00');
    g.fillStyle = light;
    g.fillRect(0,0,128,128);
    return c;
  }
  const fire = lightTexture('#ff7531');
  const gold = lightTexture('#ffba44');
  const mist = lightTexture('#53d9c6');

  function glow(x,y,r,texture=fire) {
    ctx.drawImage(texture,round(x-r),round(y-r),r*2,r*2);
  }
  function tile(name, x, y) {
    const [sx,sy,w,h] = STONE[name];
    ctx.drawImage(images.stone,sx,sy,w,h,round(x),round(y),w,h);
  }
  function onScreen(x, margin = 80) {
    return x >= cam.x-margin && x <= cam.x+W+margin;
  }
  function repeat(offset, size, paint) {
    const start=round(offset-Math.ceil(offset/size)*size);
    for(let x=start;x<W;x+=size) paint(x);
  }
  function background(t) {
    const travel = cam.x+115;
    const horizon = 100-cam.y;
    const center = round(W/2);
    const moon = WORLD.roomIndex % 3 === 2;
    const throne = WORLD.roomIndex % 3 === 0;
    const sky = images[throne ? 'sky-ember' : moon ? 'sky-moon' : 'sky'];
    const far = moon ? images.hills : images.spires;
    const near = moon ? images.gallery : images.city;
    ctx.fillStyle='#1d1731';
    ctx.fillRect(0,0,W,H);
    // The throne and eclipse share an axis in the middle of the arena.
    // Preserve a small parallax gap at the gates without hiding the sun.
    const offset = throne ? cam.x+center-WORLD.roomWidth/2 : travel;
    ctx.drawImage(sky, round(center-sky.width/2-offset*(throne ? .23 : .023)), round(-80+horizon*.14));
    repeat(center-far.width/2-offset*(throne ? .25 : .09), far.width, x=>
      ctx.drawImage(far,x,round(-73+horizon*.22)));
    // Small flock circling between the skylines.
    for (let i=0;i<9;i++){
      const x=round(center+sin(t*.095+i*.07)*164+i*10-75-offset*(throne ? .27 : .11));
      const y=round(128+sin(t*.24+i*1.1)*9+i*2+horizon*.28);
      const wing=round(2.1*sin(i+t*9));
      ctx.fillStyle='#341e39';
      ctx.fillRect(x,y,3,1);
      ctx.fillRect(x-2,y+wing,2,1);
      ctx.fillRect(x+3,y+wing,2,1);
    }
    repeat(center-near.width/2-offset*.28, near.width, x=>
      ctx.drawImage(near,x,round(-76+horizon*.38)));
    const vault=-140+horizon*.72;
    if(vault>0) {
      ctx.fillStyle='#171327';
      ctx.fillRect(0,0,W,Math.ceil(vault));
    }
    if (throne) {
      const x = round(center-offset*.32);
      const y = round(horizon*.66);
      tile('throne',x-318,y);
      if (WORLD.enemies.length) glow(x,y+166,25+sin(t*3)*5);
    } else repeat(center-320-travel*.58,640,x=>tile('arch',x,vault));
    repeat(-travel*.82,480,x=>tile('rail',x,258+horizon*.9));
    for (let i=0;i<50;i++){
      const x=floor(((i*251+sin(t+i)*12+t*9-travel*.8)%W+W)%W);
      const y=floor(350-((i*123+t*(9+i%12))%350)+horizon*.46);
      ctx.fillStyle=moon ? '#a6edffbf' : i%4 ? '#ffb46395':'#fcd48bcd';
      ctx.fillRect(x,y,1+(i%3===0),1+(i%6===0));
    }
  }

  function flame(x,y,t,scale) {
    const h=round(scale*(11+sin(t*11)*2+cos(t*17)));
    const lean=round(sin(t*7)*2);
    ctx.fillStyle='#eb4929';
    ctx.beginPath();
    ctx.moveTo(x-scale*4,y);
    ctx.lineTo(x-scale*5,y-h*.6);
    ctx.lineTo(x-1,y-h*.35);
    ctx.lineTo(x+lean,y-h-5);
    ctx.lineTo(x+4*scale,y-h*.28);
    ctx.lineTo(x+scale*2,y);
    ctx.fill();
    ctx.fillStyle='#ffac38';
    ctx.fillRect(x-2,y-h*.47,5,h*.47);
    ctx.fillStyle='#fff2a4';
    ctx.fillRect(x-1,y-4,3,4);
    ctx.fillRect(x+lean+2,y-6-round(t*18%20),1,2);
  }
  function lamps(t) {
    for (const torch of WORLD.torches) {
      const {x,y,flicker} = torch;
      if (!onScreen(x)) continue;
      const phase=t+flicker;
      tile('post',x-18,y-3);
      glow(x,y-6,round(54+4*sin(phase*15)));
      flame(x,y,phase,1.25);
    }
    ctx.strokeStyle='#342335';
    ctx.lineWidth=1;
    for(const chain of WORLD.chains) {
      if (!onScreen(chain.anchorX,144)) continue;
      ctx.fillStyle='#171222';
      if (cam.y < chain.anchorY) ctx.fillRect(chain.anchorX-1, Math.floor(cam.y)-6, 3, chain.anchorY-Math.floor(cam.y)+6);
      for (let j=1;j<chain.nodes.length;j++) {
        const n=chain.nodes[j];
        if (n.y < cam.y-12) continue;
        const a = chain.nodes[j-1];
        ctx.save();
        ctx.translate(round(a.x), round(a.y));
        if (chain.awake) ctx.rotate(Math.atan2(a.x-n.x, n.y-a.y));
        ctx.fillStyle='#171222';
        ctx.fillRect(-1,0,3,13);
        ctx.strokeRect(-2.5,.5,5,10);
        ctx.fillStyle='#835057';ctx.fillRect(2,1,1,6);
        ctx.restore();
      }
    }
    for (const lamp of WORLD.chandeliers) {
      if (!onScreen(lamp.x) || lamp.state==='crashed') continue;
      const x=round(lamp.x),y=round(lamp.y);
      if(lamp.state==='hanging') {
        const start=lamp.anchorY + floor((cam.y-lamp.anchorY-8)/9)*9;
        ctx.fillStyle='#180e20';ctx.fillRect(x-2,start,4,y-start);
        for(let j=start;j<y;j+=9) {
          if(j<cam.y-10)continue;
          ctx.strokeRect(x-3.5,j+.5,7,7);
          ctx.fillStyle='#a35e40';ctx.fillRect(x+2,j+1,1,5);
        }
      }
      tile('brazier',x-28,y-25);
      glow(x,y-8,67);
      flame(x-18,y-17,t+.86,.76);
      flame(x+18,y-17,t+.42,.76);
      flame(x,y,t,1.35);
    }
  }

  function landmarks(t) {
    const sh=WORLD.shrine;
    if (sh && onScreen(sh.x,110)) {
      tile('shrine',sh.x-54,sh.y-74);
      if(!sh.used) {
        const x=sh.x,y=round(sh.y-70+sin(t*3)*3);
        glow(x,y,56,gold);
        ctx.strokeStyle='#ffedb9';ctx.lineWidth=1;
        ctx.beginPath();ctx.arc(x,y,14,0,2*Math.PI);ctx.stroke();
        ctx.fillStyle='#ffce54';
        ctx.beginPath();ctx.moveTo(x-6,y);ctx.lineTo(x,y-11);
        ctx.lineTo(x+6,y);ctx.lineTo(x,y+11);ctx.fill();
        ctx.fillStyle='#fff8cc';ctx.fillRect(x-1,y-7,3,14);
        for(let j=0;j<9;j++)ctx.fillRect(round(x+sin(t+j*7)*23),y-29+round((t*15+j*7)%60),1,2);
      }
    }
    const gate=WORLD.portal;
    if (gate && onScreen(gate.x,130)) {
      const {x,y}=gate;
      tile('portal',x-68,y-158);
      if (!WORLD.enemies.length) {
        glow(x,y-50,94,mist);
        ctx.fillStyle='#96ffe2';
        ctx.fillRect(x-1,y-103,3,103);
        ctx.strokeStyle='#78dabe';ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(x-29,y);ctx.lineTo(x-29,y-78);
        ctx.lineTo(x,y-112);ctx.lineTo(x+29,y-78);ctx.lineTo(x+29,y);ctx.stroke();
        for (let i=0;i<17;i++) {
          ctx.fillRect(round(x+cos(i*7+t)*22),y-round((t*27+i*19)%78),2,4);
        }
      }
    }
  }

  function terrain() {
    const fy = WORLD.FLOOR_Y;
    for (const p of WORLD.platforms) {
      if (p.type === 'floor') {
        for (let x=floor(cam.x/768)*768;x<cam.x+W+8;x+=768) tile('floor',x,fy);
      } else if (p.type==='plat') {
        if (onScreen(p.x,280)) tile('ledge'+p.w,p.x,p.y);
      } else if (p.y < 0) {
        if (onScreen(p.x,200)) {
          ctx.save();
          ctx.translate(p.x<0?0:WORLD.roomWidth,fy);
          if(p.x>0)ctx.scale(-1,1);
          const [,,width,height]=STONE.edge;
          if(cam.y<fy-height) {
            ctx.fillStyle='#19172a';
            ctx.fillRect(-width,-860,width,860-height);
            ctx.fillStyle='#64536a';ctx.fillRect(-2,-860,2,860-height);
          }
          tile('edge',-width,-height);
          ctx.restore();
        }
      } else if (onScreen(p.x)) tile('column',p.x,p.y);
    }
    for (const b of WORLD.barrels) if(onScreen(b.x)) tile('barrel', b.x,b.y);
  }

  function dropped(w) {
    const large = w.ownerType === 'warden';
    ctx.save();
    ctx.translate(round(w.x), round(w.y));
    ctx.rotate(w.rot);
    ctx.scale(.75,.75);
    tile(large ? 'axe':'cleaver', -38, large ? -31 : -16);
    ctx.restore();
  }

  function draw(t) {
    lamps(t);
    landmarks(t);
    terrain();
    for (const orb of WORLD.lootOrbs) {
      if(!onScreen(orb.x))continue;
      const x=round(orb.x), y=round(orb.y);
      glow(x,y,22,orb.type==='hp'?mist:gold);
      ctx.fillStyle=orb.type==='hp'?'#8cfaca':'#ffe287';
      ctx.fillRect(x-4,y-4,8,8);
      ctx.fillStyle='#fffee5';ctx.fillRect(x-2,y-3,3,3);
    }
  }
  return { background, draw, dropped, onScreen, glow };
})();
