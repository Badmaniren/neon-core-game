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
  Actors.knight(player);
  RelicEffects.foreground(t);
  drawEffects(t);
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
    ctx.font = ft.big ? 'bold 14px sans-serif' : 'bold 12px sans-serif';
    const x = Math.round(ft.x), y = Math.round(ft.y);
    ctx.strokeText(ft.text,x,y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text,x,y);
  }
}
