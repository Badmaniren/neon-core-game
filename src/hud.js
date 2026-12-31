// The HUD reads the simulation once per frame. Touch and keyboard both
// go through Controls, including when focus moves to a modal dialog.
const hud = (() => {
  const elements = new Map();
  const byId = id => {
    if (!elements.has(id)) elements.set(id, document.getElementById(id));
    return elements.get(id);
  };
  const icons = new Map(RELIC_POOL.map(rel => [rel.name, rel]));
  const last = new Map();
  const changed = (id, value) => {
    if (last.get(id) === value) return false;
    last.set(id, value);
    return true;
  };
  const text = (id, value) => {
    if (changed(id, value)) byId(id).textContent = value;
  };
  const scale = (id, amount, axis = 'X') => {
    const value = Math.round(Math.min(1, Math.max(0, amount)) * 1000) / 1000;
    if (changed(id, value)) byId(id).style.transform = 'scale' + axis + '(' + value + ')';
  };
  function relicCard(rel, index, remembered=false) {
    const card = document.createElement('button');
    card.className = 'relic-card';
    card.dataset.relic = rel.id;
    const {gained,lost} = Relics.preview(player,rel);
    const label=(rel.weapon ? (player.weaponRelic && player.weaponRelic!==rel.id?'Смена оружия':'Оружие') : 'Реликвия')
      +Relics.rankText(player,rel,true)+(remembered?' · Память':'');
    card.classList.toggle('remembered',remembered);
    const delta = (list,sign) => list.length ? sign+list[0].name+(list.length>1?' и ещё '+(list.length-1):'') : '';
    card.classList.toggle('linked',gained.length>0);
    card.innerHTML = '<kbd>'+(index+1)+'</kbd>'+discoveryMark(rel.id)+'<span class="medal">'+relicIcon(rel)
      +'</span><span class="rarity">'+label+'</span><strong>'+rel.name+'</strong><p>'+Relics.description(player,rel,true)+'</p>'
      +(gained.length||lost.length ? '<span class="preview">'+delta(gained,'+ ')
        +'<span>'+delta(lost,'− ')+'</span></span>' : '');
    return card;
  }
  function inventory(relics) {
    const counts = new Map();
    for (const name of relics) counts.set(name, (counts.get(name) || 0) + 1);
    const names = [], symbols = [];
    for (const [name, count] of counts) {
      const label = name + (count > 1 ? ' ×' + count : '');
      names.push(label);
      const rel = icons.get(name);
      if (rel && (!rel.weapon || player.weaponRelic===rel.id)) {
        const markup='<span data-relic="'+rel.id+'" title="'+label+'">'+relicIcon(rel)+'</span>';
        if (rel.weapon) symbols.unshift(markup);
        else symbols.push(markup);
      }
    }
    byId('relics-list').innerHTML = symbols.join('');
    text('inventory', names.join('  ·  '));
  }

  let unlockUntil = 0;
  let warningUntil = 0;
  function unlock(rel,change) {
    const notice=byId('unlock');
    notice.hidden=false;
    notice.style.opacity=1;
    unlockUntil=simulationTime+2.2;
    const gain=change.gained.length;
    const names=change.gained.map(l=>l.name);
    text('unlock-title',gain ? names.slice(0,2).join(' · ')+(gain>2?' +'+(gain-2):'') : rel.name);
    text('unlock-detail',gain ? (gain===1?'Новая связка':'Новые связки') : rel.weapon?'Оружие в руках':'Реликвия получена');
  }
  function roomStart() {
    unlockUntil=0;
    byId('unlock').hidden=true;
  }
  function update() {
    if (changed('storage',progress.status)) {
      Ritual.warning('storage-toast',progress.status);
      warningUntil = progress.status ? simulationTime+5 : 0;
    }
    if (warningUntil && simulationTime>=warningUntil) {
      warningUntil=0;
      byId('storage-toast').hidden=true;
    }
    if (unlockUntil) {
      const seconds=unlockUntil-simulationTime;
      if (seconds<=0) {
        unlockUntil=0;
        byId('unlock').hidden=true;
      } else if (seconds<.4) byId('unlock').style.opacity=seconds*2.5;
    }
    const health = player.hp / player.maxHp;
    const danger = health > 0 && health <= .25;
    if (changed('danger', danger)) byId('hud').classList.toggle('danger', danger);

    if (changed('use', interaction)) {
      byId('btn-use').style.display = interaction ? 'flex' : 'none';
      text('use-name', interaction === 'shrine' ? 'Алтарь' : 'Врата');
    }
    scale('hp-Fill', health);
    scale('hp-Lag', health);
    scale('ward-fill',player.ward/RelicCombat.wardLimit(player));
    if (changed('ward',player.ward)) {
      byId('ward-count').hidden=!player.ward;
      text('ward-count','+'+player.ward);
    }
    const ignited=player.igniteWindow>0;
    if (changed('ignite',ignited)) {
      byId('btn-atk').classList.toggle('primed',ignited);
      byId('btn-atk').setAttribute('aria-label',ignited ? 'Удар: огненный заряд' : 'Удар');
      byId('ignite-cue').hidden=!ignited;
    }
    // Simulation time, not a CSS animation: hitstop, pause and expiry agree.
    scale('ignite-fill',Math.ceil(100*player.igniteWindow/Relics.rules.spur.window)/100);
    text('hp-txt', Math.max(0, Math.ceil(player.hp)) + ' / ' + player.maxHp);
    text('atk-txt', player.dmg);
    text('souls-txt', player.souls);
    const isBoss = WORLD.roomIndex % 3 === 0;
    if (changed('room', WORLD.roomIndex)) {
      text('room-name', 'Зал ' + WORLD.roomIndex + ' · ' + (isBoss ? 'Престол' : WORLD.roomIndex % 3 === 2 ? 'Лунный свод' : 'Цитадель пепла'));
    }
    const alive = WORLD.enemies.length;
    if (changed('count', alive)) {
      byId('room-status').classList.toggle('clear', !alive);
    }
    const targets = alive ? WORLD.enemies : WORLD.portal ? [WORLD.portal] : [];
    const left = cam.x-10, right = cam.x+W-10;
    const hidden = !targets.some(t => t.x>=left && t.x<=right);
    const leftHint = hidden && targets.some(t => t.x<left);
    const rightHint = hidden && targets.some(t => t.x>right);
    const status = alive ? 'Врагов в зале · ' + alive : 'Врата открыты';
    text('room-status', (leftHint ? '←  ' : '') + status + (rightHint ? '  →' : ''));
    const boss = isBoss && WORLD.enemies.find(e => e.type === 'boss' && e.hp > 0);
    if (changed('boss', !!boss)) byId('boss').hidden = !boss;
    if (boss) scale('boss-hp', boss.hp / boss.maxHp);
    if (changed('relics', player.relics.length)) inventory(player.relics);
    const combo = player.comboWindow > 0 || player.atkTimer > 0 ? player.comboStep : 0;
    if (changed('combo', combo)) {
      for (let i = 1; i <= 3; i++) byId('cd-' + i).classList.toggle('active', combo >= i);
    }
    const counter = WORLD.enemies.some(parryCue);
    if (changed('counter', counter)) byId('btn-parry').classList.toggle('cue', counter);
    if (changed('hang', !!player.ledgeGrab)) byId('btn-jmp').classList.toggle('cue', !!player.ledgeGrab);
    scale('cd-atk', player.atkCd / player.atkCdMax, 'Y');
    scale('cd-dash', player.dashCd / player.dashCdMax, 'Y');
    if (changed('evading',player.dodgeWindow>0)) byId('btn-dash').classList.toggle('evading',player.dodgeWindow>0);
    scale('cd-parry', player.parryCd / player.parryCdMax, 'Y');

    // Fade only the controls nearest an actor. Their hit areas never move.
    let stickCovered = false, buttonsCovered = false;
    for (let i = -1; i < alive && !(stickCovered && buttonsCovered); i++) {
      const body = i < 0 ? player : WORLD.enemies[i];
      const x = body.x + body.w / 2 - cam.x;
      const feet = body.y + body.h - cam.y;
      if (x < -16 || x > W+16 || feet < H-178 || feet - body.h > H) continue;
      if (x < 155) stickCovered = true;
      if (x > W-220) buttonsCovered = true;
    }
    if (changed('stick', stickCovered)) byId('stick-zone').classList.toggle('crowded', stickCovered);
    if (changed('actions', buttonsCovered)) byId('buttons').classList.toggle('crowded', buttonsCovered);
  }
  function dialog(open) {
    byId('hud').inert = open;
  }
  return { update, dialog, relicCard, roomStart, unlock };
})();

function updateHUD() { hud.update(); }
