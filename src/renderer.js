// Restart the simulation on the usual next frame. For a short, skippable
// death pose keep only the last background pixels and screen coordinates,
// never the old world, actors, input buffers or attack callbacks.
const DefeatView = (() => {
  let shot;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  function capture(t) {
    if (reduced?.matches || shot) return;
    const bg=document.createElement('canvas');
    bg.width=W; bg.height=H;
    bg.getContext('2d').drawImage(canvas,0,0);
    const offset=ctx.getTransform();
    const x=player.x+player.w/2, feet=player.y+player.h;
    let floor=WORLD.FLOOR_Y;
    for (const p of WORLD.platforms) {
      if (p.y>=feet && p.y<floor && x>p.x && x<p.x+p.w) floor=p.y;
    }
    shot={bg,start:t,x:x+offset.e,feet:feet+offset.f,drop:floor-feet,dir:player.facing};
  }
  function draw(t) {
    if (!shot) return;
    const {bg,start,x,feet,dir,drop}=shot;
    const age=t-start;
    const moving=input.x || input.y || !player.grounded || player.dashTimer>0 ||
      player.atkTimer>0 || player.parryWindow>0;
    if (age>=.46 || reduced?.matches || bg.width!==W || bg.height!==H ||
        (player.hp>0 && (moving || WORLD.roomIndex!==1 || paused || pausedForModal))) {
      bg.width=bg.height=0;
      shot=null;
      return;
    }
    ctx.save();
    const fade=Math.min(1,(.46-age)/.15);
    ctx.globalAlpha=fade;
    ctx.drawImage(bg,0,0);
    ctx.fillStyle='#200d21';
    ctx.globalAlpha=fade*Math.min(.57,age*4);
    ctx.fillRect(0,0,W,H);
    ctx.globalAlpha=fade;
    const descent=Math.min(.21,Math.sqrt(Math.max(0,drop)/2200));
    const fall=descent ? drop*Math.min(1,(age/descent)**2) : 0;
    Actors.fallen(x,feet+fall,dir,Math.max(0,(age-descent)/(.34-descent)));
    ctx.restore();
  }
  return { capture,draw };
})();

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
  if (player.hp<=0 && pendingRoom===1) DefeatView.capture(t);
  Actors.knight(player);
  RelicEffects.foreground(t);
  drawEffects(t);
  ctx.globalAlpha=1;
  for (const e of WORLD.enemies) if (e.hp > 0 && Scene.onScreen(e.x,40)) Actors.signal(e);
  ctx.restore();
  DefeatView.draw(t);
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
