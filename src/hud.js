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
  function relicIcon(rel) {
    const name = rel.id === 'cleaver' ? 'sword' : rel.id;
    return '<svg aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  }
  function relicCard(rel, index) {
    const card = document.createElement('button');
    card.className = 'relic-card';
    card.dataset.relic = rel.id;
    card.innerHTML = '<kbd>' + (index + 1) + '</kbd><span class="medal">' + relicIcon(rel)
      + '</span><strong>' + rel.name + '</strong><p>' + rel.desc + '</p>';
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
      if (rel) {
        symbols.push('<span data-relic="' + rel.id + '" title="' + label + '">' + relicIcon(rel)
          + (count > 1 ? '<b>' + count + '</b>' : '') + '</span>');
      }
    }
    byId('relics-list').innerHTML = symbols.join('');
    text('inventory', names.join('  ·  '));
  }

  let defeatUntil = 0;
  function roomStart(summary) {
    const notice = byId('defeat');
    notice.hidden = !summary;
    defeatUntil = 0;
    if (summary) {
      text('last-run', 'Зал ' + summary.room + ' · Пепел ' + summary.souls);
      defeatUntil = simulationTime + 2;
      notice.style.opacity = 1;
    }
  }
  function update() {
    if (defeatUntil) {
      const seconds = defeatUntil - simulationTime;
      if (seconds <= 0) {
        defeatUntil = 0;
        byId('defeat').hidden = true;
      } else if (seconds < .5) {
        byId('defeat').style.opacity = seconds * 2;
      }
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
  return { update, dialog, relicCard, roomStart };
})();

function updateHUD() { hud.update(); }
