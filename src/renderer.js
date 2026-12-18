// The lethal tick freezes the room. Move only the falling pose, using
// the same platform support as before. No copy of the world is needed.
function drawDefeat(age) {
  const x = player.x + player.w/2, feet = player.y + player.h;
  let floor = WORLD.FLOOR_Y;
  for (const p of WORLD.platforms) {
    if (p.y>=feet && p.y<floor && x>p.x && x<p.x+p.w) floor=p.y;
  }
  const drop = Math.max(0,floor-feet);
  const descent = Math.min(.21,Math.sqrt(drop/2200));
  const fall = descent ? drop*Math.min(1,(age/descent)**2) : 0;
  ctx.fillStyle = '#200d21';
  ctx.globalAlpha = Math.min(.57,age*4);
  ctx.fillRect(cam.x-12,cam.y-12,W+24,H+24);
  ctx.globalAlpha = Math.max(0,Math.min(1,(DEFEAT_DURATION-age)/.15));
  Actors.fallen(x,feet+fall,player.facing,Math.max(0,(age-descent)/(.34-descent)));
}

function render() {
  if (!Assets.ready) return;
  const t = simulationTime;
  Scene.background(t);
  ctx.save();
  // Neither screen shake nor particles generated here consume gameplay RNG.
  const shake = feedback.values.shake ? cam.shake * .38 : 0;
  ctx.translate(Math.round(-cam.x + Math.sin(t*163)*shake), Math.round(-cam.y + Math.cos(t*197)*shake));
  Scene.draw(t);
  ctx.fillStyle = '#761d31';
  for (const b of WORLD.bloodStains) ctx.fillRect(Math.round(b.x),b.y-2,Math.round(b.w),3);
  for (const c of WORLD.corpses) if (Scene.onScreen(c.x)) Actors.debris(c);
  for (const w of WORLD.droppedWeapons) if (Scene.onScreen(w.x)) Scene.dropped(w);
  RelicEffects.behindActors(t);
  for (const e of WORLD.enemies) if (e.hp > 0 && Scene.onScreen(e.x,135)) Actors.enemy(e);
  if (transition?.kind==='death') {
    if (!reducedMotion?.matches) drawDefeat(transition.age);
    ctx.restore();
    return;
  }
  Actors.knight(player);
  RelicEffects.foreground(t);
  drawEffects(t);
  ctx.globalAlpha=1;
  for (const e of WORLD.enemies) if (e.hp > 0 && Scene.onScreen(e.x,40)) Actors.signal(e);
  ctx.restore();
}

function drawEffects(t) {
  for (const sw of WORLD.shockwaves) {
    const x = Math.round(sw.x), y = WORLD.FLOOR_Y;
    Scene.glow(x,y-8,43);
    for (let i=0; i<6; i++) {
      const h = Math.round(20 - 2.5*i + Math.sin(t*32+i)*3);
      ctx.fillStyle = i===0 ? '#fff3a0' : '#ff783d';
      ctx.fillRect(x - i*4*Math.sign(sw.vx), y-h, 3, h);
    }
  }
  for (const bolt of WORLD.lightningBolts) {
    ctx.globalAlpha = bolt.life / bolt.maxLife;
    ctx.strokeStyle = '#40acd8'; ctx.lineWidth = 5;
    ctx.beginPath();
    for (const point of bolt.points) ctx.lineTo(point.x,point.y);
    ctx.stroke();
    ctx.strokeStyle = '#efffff'; ctx.lineWidth = 2; ctx.stroke();
  }
  for (const pt of WORLD.particles) {
    if (!Scene.onScreen(pt.x,10)) continue;
    ctx.fillStyle = pt.color;
    ctx.globalAlpha = Math.min(1, pt.life / pt.maxLife);
    if (pt.streak) {
      const n=Math.ceil(8*ctx.globalAlpha);
      for (let i=0;i<n;i++) {
        ctx.fillRect(Math.round(pt.x-pt.vx*i/320),Math.round(pt.y-pt.vy*i/320),i<2?2:1,1);
      }
      continue;
    }
    const size = Math.ceil(pt.size * ctx.globalAlpha * .85);
    ctx.fillRect(Math.round(pt.x),Math.round(pt.y),size,size);
  }
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#0d0816';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  for (const ft of WORLD.floatTexts) {
    ctx.globalAlpha = Math.min(1,ft.life*4);
    ctx.font = ft.font;
    const x = Math.round(ft.x), y = Math.round(ft.y);
    ctx.strokeText(ft.text,x,y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text,x,y);
  }
}

// A still illustration made from the same local skyline, stone and poses
// as combat. Draw once on entry, independent of the run and its RNG.
function drawRitual(plate, first) {
  const c=plate.getContext('2d');
  c.imageSmoothingEnabled=false;
  const images=Assets.images;
  const sky=images[first?'sky':'sky-ember'];
  const cx=260, foot=294;
  const tile=(key,x,y)=>{
    const [sx,sy,w,h]=STONE[key];
    c.drawImage(images.stone,sx,sy,w,h,x,y,w,h);
  };
  c.drawImage(sky,cx-sky.width/2,-86);
  c.drawImage(images.spires,cx-images.spires.width/2,-74);
  c.drawImage(images.city,cx-images.city.width/2,-65);
  tile('arch',-60,-62);
  tile('rail',20,244);
  for(const x of [109,411]) {
    tile('post',x-18,204);
    const fire=c.createRadialGradient(x,202,1,x,202,54);
    fire.addColorStop(0,'#ff934dcc'); fire.addColorStop(1,'#e6412600');
    c.fillStyle=fire;
    c.fillRect(x-54,148,108,108);
  }
  tile('floor',-136,326);
  c.drawImage(images.dais,0,0);
  const shade=c.createRadialGradient(cx,190,130,cx,190,281);
  shade.addColorStop(0,'#11081600'); shade.addColorStop(1,'#100d19e0');
  c.fillStyle=shade;
  c.fillRect(0,0,520,390);
  const poses=ATLAS.greatsword;
  const [x,y,w,h,ox,oy]=first?poses.idle[0]:poses.fallDeath[6];
  c.drawImage(images.actors,x,y,w,h,cx-ox*2,foot-oy*2,w*2,h*2);
}
