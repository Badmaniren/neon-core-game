// A relic may add damage to an impact, but never recursively fire melee
// procs or cancel an attack in progress. All lethal paths use finishEnemy.
const RelicCombat = (() => {
  const {aegis,spur,frost,bell,star,lantern,steam:burst}=Relics.rules;
  const cx = e => e.x + e.w/2, cy = e => e.y + e.h/2;
  const alive = e => e.hp > 0 && !e.deathHandled;
  const distance = (x,y,e) => Math.hypot(cx(e)-x,cy(e)-y);
  const visible = (x,y,e) => hasLineOfSight(x,y,cx(e),cy(e));
  const wardLimit = p => p.links.bastion ? aegis.bastion : aegis.limit;
  function fx(kind,x,y,life=.42,data={}) {
    if (WORLD.relicFx.length >= 32) WORLD.relicFx.shift();
    WORLD.relicFx.push({kind,x,y,life,maxLife:life,...data});
  }
  function attune(r) {
    fx('attune',cx(player),player.y,1,{icon:r.icon});
  }
  function hit(e,amount,color,source) {
    if (!alive(e)) return;
    e.hp-=amount;
    e.alert=true;
    e.flashTimer=Math.max(e.flashTimer,.083);
    addFloatText(cx(e),e.y-5,String(amount),color);
    spawnParticles(cx(e),cy(e),color,5,130);
    if (e.hp<=0) finishEnemy(e,Math.sign(cx(e)-cx(player))*130,'greatsword',source);
  }
  function fillWard(value) {
    const gain=Math.min(wardLimit(player)-player.ward,value);
    if (gain<=0) return;
    player.ward+=gain;
    fx('ward',cx(player),cy(player),.39);
    sfx.ward();
  }
  function absorb(dmg) {
    if (!player.ward) return dmg;
    const absorbed=Math.min(dmg,player.ward);
    player.ward-=absorbed;
    const x=cx(player),y=cy(player);
    fx('break',x,y,.37);
    spawnParticles(x,y,'#99eaff',10,145);
    addFloatText(x,player.y-8,'Щит −'+absorbed,'#acf4ff');
    sfx.ward();
    if (dmg===absorbed) player.invuln=Math.max(player.invuln,.24);
    return dmg-absorbed;
  }
  function heal(value) {
    const amount=Math.min(player.maxHp-player.hp,value);
    player.hp+=amount;
    if (player.links.overflow && value>amount) fillWard(value-amount);
    if (amount>0) addFloatText(cx(player),player.y-12,'+'+amount,'#83dfa9');
    return amount;
  }
  function parry(e) {
    if (player.ranks.aegis) fillWard(wardLimit(player));
    if (player.links.watch) summon(cx(e),cy(e));
  }
  function rolled() {
    if (!player.ranks.spur) return;
    player.igniteWindow=spur.window;
    fx('prime',cx(player),player.y+player.h-5,.32);
    sfx.ignite();
  }

  function steam(e,source='steam') {
    if (!player.links.steam || !e.burning || !e.chilled) return;
    e.chilled=0;
    e.burning=null;
    const x=cx(e), y=cy(e);
    fx('steam',x,y,.48);
    sfx.steam();
    for (const target of WORLD.enemies) {
      if (alive(target) && distance(x,y,target)<=burst.reach && visible(x,y,target)) {
        hit(target,Math.round(player.dmg*1.45),'#d8ffff',source);
      }
    }
  }
  function chill(e,source) {
    if (!alive(e)) return;
    if (!e.chilled) {
      fx('chill',cx(e),cy(e),.36);
      sfx.chill();
    }
    e.chilled=frost.duration;
    steam(e,source);
  }
  function ignite(e) {
    if (!alive(e)) return;
    const damage=Math.round(player.dmg*.32)*(player.links.cinder ? 2 : 1);
    e.burning={remaining:spur.ticks,next:spur.interval,damage};
    fx('fire',cx(e),cy(e),.37);
    sfx.ignite();
    steam(e);
  }
  function condition(e,dt) {
    e.chilled=Math.max(0,e.chilled-dt);
    const fire=e.burning;
    if (!fire) return;
    fire.next-=dt;
    while (fire.next<=1e-8 && fire.remaining && alive(e)) {
      fire.next+=spur.interval;
      fire.remaining--;
      hit(e,fire.damage,'#ffae5e','fire');
    }
    if (!fire.remaining) e.burning=null;
  }
  function melee(e,first,step) {
    // Only one echo / charge per swing, including a cleave across a group.
    if (first && step===3 && player.ranks.bell) echo(cx(e),cy(e));
    if (step===2 && player.ranks.frost) chill(e);
    if (first && player.igniteWindow>0) {
      player.igniteWindow=0;
      ignite(e);
    }
  }
  function echo(x,y) {
    const radius=player.links.chord ? bell.chord : bell.reach;
    WORLD.echoes.push({x,y,radius,damage:Math.round(player.dmg*.96),crystal:!!player.links.crystal,timer:bell.delay});
    sfx.bell(false);
  }
  function ring(pulse) {
    const {x,y,radius,damage,crystal} = pulse;
    fx('echo',x,y,.34,{radius});
    sfx.bell(true);
    for (const e of WORLD.enemies) {
      if (!alive(e) || distance(x,y,e)>radius || !visible(x,y,e)) continue;
      const shatter = crystal && e.chilled>0;
      if (shatter) {
        e.chilled=0;
        fx('shatter',cx(e),cy(e),.35);
      }
      hit(e,shatter ? damage*2 : damage,shatter?'#b8f4ff':'#ffdb89','echo');
    }
  }

  function plunge(y) {
    const x=cx(player);
    const empowered=player.ranks.star && y-player.plungeStart>=star.height;
    const range=empowered ? star.boostedReach : star.reach;
    const damage=Math.round(player.dmg*(empowered ? star.boostedDamage : star.damage));
    player.plungeStart=0;
    if (empowered) {
      fx('star',x,y,.52);
      sfx.star();
      if (player.links.toll) echo(x,y-30);
      if (player.links.rift) {
        const struck=new Set();
        for (const dir of [-1,1]) WORLD.fissures.push({
          x, y, vx:dir*390, life:.72, damage:Math.round(player.dmg*.87), struck
        });
      }
    }
    for (const e of WORLD.enemies) {
      if (!alive(e) || Math.abs(cx(e)-x)>=range || Math.abs(e.y+e.h-y)>=65 ||
          !visible(x,player.y+20,e)) continue;
      applyAnatomyDamage(e,damage,Math.sign(cx(e)-x)*340,true,player.weaponType);
      if (empowered && player.links.meteor) ignite(e);
    }
  }
  function advanceRift(w,dt) {
    const next=w.x+w.vx*dt;
    if (!hasLineOfSight(w.x,w.y-4,next,w.y-4) || !WORLD.platforms.some(p=>
        p.y===w.y && next>=p.x && next<=p.x+p.w)) return false;
    w.x=next;
    w.life-=dt;
    for (const e of WORLD.enemies) {
      if (w.struck.has(e) || !alive(e) || Math.abs(cx(e)-w.x)>e.w/2+7 ||
          Math.abs(e.y+e.h-w.y)>34 || !visible(w.x,w.y-5,e)) continue;
      w.struck.add(e);
      hit(e,w.damage,'#ffb361','rift');
    }
    return w.life>0;
  }

  function summon(x,y) {
    if (WORLD.wisps.length>=lantern.limit) WORLD.wisps.shift();
    WORLD.wisps.push({x,y,life:lantern.life,wait:.32,damage:Math.round(player.dmg*.76),
      feast:!!player.links.feast,arc:!!player.links.arc});
  }
  function killed(e,source) {
    if (player.vampOnKill) heal(player.vampOnKill);
    if (player.ranks.lantern && source!=='wisp') summon(cx(e),cy(e));
  }
  function nearest(x,y,range,exclude) {
    let best;
    for (const e of WORLD.enemies) {
      if (e===exclude || !alive(e)) continue;
      const d=distance(x,y,e);
      if (d<range && visible(x,y,e)) { best=e; range=d; }
    }
    return best;
  }
  function advanceWisp(w,dt,index) {
    w.life-=dt;
    if (w.life<=0) return false;
    w.wait-=dt;
    const e=w.wait<=0 && nearest(w.x,w.y,295);
    const a=simulationTime*3+index*2.09;
    const tx=e?cx(e):cx(player)+Math.cos(a)*28;
    const ty=e?cy(e):player.y-8+Math.sin(a)*8;
    const dx=tx-w.x, dy=ty-w.y, d=Math.hypot(dx,dy);
    if (e && d<=12) {
      hit(e,w.damage,'#98ffe4','wisp');
      fx('wisp',w.x,w.y,.35);
      sfx.wisp();
      if (w.feast) heal(lantern.feast);
      const other=w.arc && nearest(w.x,w.y,225,e);
      if (other) {
        spawnLightningBolt(w.x,w.y,cx(other),cy(other));
        hit(other,w.damage,'#a4e2ff','wisp');
        // The whole chain, including steam kills, belongs to the same
        // wisp. Never mutate the summon queue while resolving it.
        if (player.links.winter) chill(other,'wisp');
      }
      return false;
    }
    const rate=e ? Math.min(1,545*dt/d) : Math.min(1,dt*6);
    const nx=w.x+dx*rate, ny=w.y+dy*rate;
    if (hasLineOfSight(w.x,w.y,nx,ny)) {
      w.x=nx;
      w.y=ny;
    }
    return true;
  }

  function tick(dt) {
    for (let j=WORLD.relicFx.length-1;j>=0;j--) {
      // 120 subtractions from a one-second effect leave ~1e-15 seconds.
      if ((WORLD.relicFx[j].life-=dt)<=1e-8) WORLD.relicFx.splice(j,1);
    }
    for (let j=WORLD.echoes.length-1;j>=0;j--) {
      const pulse=WORLD.echoes[j];
      pulse.timer-=dt;
      if (pulse.timer<=0) {
        WORLD.echoes.splice(j,1);
        ring(pulse);
      }
    }
    for (let j=WORLD.fissures.length-1;j>=0;j--) {
      if (!advanceRift(WORLD.fissures[j],dt)) WORLD.fissures.splice(j,1);
    }
    for (let j=WORLD.wisps.length-1;j>=0;j--) {
      if (!advanceWisp(WORLD.wisps[j],dt,j)) WORLD.wisps.splice(j,1);
    }
  }
  return {attune,wardLimit,absorb,heal,parry,rolled,chill,condition,melee,plunge,killed,tick};
})();
