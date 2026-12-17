// The renderer samples only simulation time. Nothing drawn here advances
// an effect or consumes a random number, including during hit-stop.
const RelicEffects = (() => {
  const {round,sin,cos,min,max,floor,PI}=Math;
  function tile(row,frame,x,y,size,alpha=1) {
    const half=round(size*.5);
    const opacity=ctx.globalAlpha;
    ctx.globalAlpha*=min(1,max(0,alpha));
    ctx.drawImage(Assets.images.relics,48*(floor(frame)%12),48*row,48,48,round(x)-half,round(y)-half,2*half,2*half);
    ctx.globalAlpha=opacity;
  }
  function ring(x,y,r,color,opacity,scale=1) {
    ctx.save();
    ctx.globalAlpha=min(1,max(0,opacity));
    ctx.strokeStyle=color;
    ctx.lineWidth=1.6;
    ctx.beginPath();
    ctx.ellipse(round(x),round(y),r,r*scale,0,0,PI*2);
    ctx.stroke();
    ctx.restore();
  }
  function behindActors(time) {
    const p=player, x=p.x+p.w/2, feet=p.y+p.h;
    if (p.ward>0) {
      const size=p.dashTimer>0?62:91;
      tile(5,time*10,x,feet-size*.41,size,.36+.16*sin(time*3));
    }
    if (p.downSmash && p.ranks.star && feet-p.plungeStart>=Relics.rules.star.height) {
      tile(6,time*22,x,feet-46,80,.84);
    }
    for (const e of WORLD.enemies) {
      if (!Scene.onScreen(e.x) || e.hp<=0 || (!e.burning && e.chilled<=0)) continue;
      const x=e.x+e.w/2,y=e.y+e.h;
      if (e.burning) {
        Scene.glow(x,y-16,42);
        tile(1,time*21,x,y-24,62,.96);
      }
      if (e.chilled>0) tile(2,time*14,x,y-28,66,min(1,e.chilled*4));
    }
    for (const pulse of WORLD.echoes) {
      const t=1-pulse.timer/Relics.rules.bell.delay;
      tile(4,time*19,pulse.x,pulse.y,50+42*t,.73);
      ring(pulse.x,pulse.y,pulse.radius*(1-t), '#ffd47e',.35+t*.32);
    }
    for (const w of WORLD.fissures) {
      tile(6,time*24,w.x,w.y-18,44,min(1,w.life*9));
    }
  }
  function blade(rect,t) {
    if (rect.length>=8) tile(1,t*21,rect[6],rect[7]-6,23,.92);
  }
  function drawFx(f,tick) {
    const t=1-f.life/f.maxLife;
    const out=1-t;
    const ease=1-out*out;
    const a=min(1,out*2);
    const {x,y}=f;
    switch (f.kind) {
      case 'attune':
        tile(4,tick,x,y-15-ease*26,64,.82*a);
        tile(0,f.icon,x,y-15-ease*26,34,a);
        break;
      case 'echo':
        ring(x,y,f.radius*ease,'#fff0a7',a);
        ring(x,y,f.radius*ease*.78,'#ea9745',out*.75);
        tile(4,tick,x,y,60+50*ease,out*.75);
        break;
      case 'star':
        tile(6,tick,x,y-43,102,a);
        ring(x,y-2,Relics.rules.star.boostedReach*ease,'#f8caff',out,.075);
        for (const dir of [-1,1]) tile(6,tick,x+dir*ease*68,y-21,52,a);
        break;
      case 'ward':
      case 'break':
        tile(5,tick,x,y,62+ease*(f.kind==='break'?62:35),a);
        break;
      case 'steam':
        tile(7,t*12,x,y+8,104,a);
        ring(x,y,Relics.rules.steam.reach*ease,'#c3ffff',out,.62);
        break;
      case 'wisp':
        ring(x,y,42*ease,'#9affe8',out);
        tile(3,tick,x,y,20+25*ease,out);
        break;
      case 'fire':
        tile(1,tick,x,y-10*t,42,out);
        break;
      case 'prime':
        ring(x,y,46*ease,'#ffb550',a,.19);
        break;
      case 'shatter':
      case 'chill':
        tile(2,tick,x,y-10*t,52+25*t,out);
        if (f.kind==='shatter') ring(x,y,65*ease,'#bcedff',out);
        break;
    }
  }
  function foreground(t) {
    const tick=t*21;
    if (player.igniteWindow>0 && player.dashTimer<=0 && player.atkTimer<=0 && !player.ledgeGrab) {
      const x=player.x+player.w/2-player.facing*19;
      const y=player.y+18+sin(t*9)*2;
      tile(1,tick,x,y,18,player.igniteWindow*4);
    }
    for (const w of WORLD.wisps) {
      if (Scene.onScreen(w.x)) tile(3,tick,w.x,w.y,27,w.life*3);
    }
    for (const f of WORLD.relicFx) if (Scene.onScreen(f.x,210)) drawFx(f,tick);
  }
  return {behindActors,foreground,blade};
})();
