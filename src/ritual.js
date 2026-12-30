// The return screen reads the settled profile. Rendering it again cannot
// claim an award or advance the room.
const Ritual = (() => {
  const el = id => document.getElementById(id);
  const label = {death:'Гибель', interrupted:'Забег прерван', victory:'Победа'};
  const messages = {
    newer:'Профиль из новой версии игры. Новый прогресс не сохранится.',
    damaged:'Профиль и копия повреждены. Игра продолжится без сохранения.',
    memory:'Хранилище недоступно. Прогресс останется только в памяти.',
    conflict:'Профиль изменён в другом окне. Этот забег не сохранится.',
    backup:'Не удалось обновить резервную копию профиля.',
    write:'Запись недоступна. Новый прогресс может быть потерян.',
    invalid:'Не удалось проверить данные. Профиль не обновлён.'
  };
  let scene = null;
  let remembered = null;
  let eligible = [];
  const memoryButton = el('btn-memory');
  const memoryModal = el('memory-modal');
  const ritual = el('ritual-modal');
  function updateMemoryButton() {
    memoryButton.hidden = !eligible.length;
    memoryButton.textContent = remembered ? 'Память ✓' : 'Память';
    memoryButton.setAttribute('aria-label', remembered ?
      'Память пепла: '+Relics.byId.get(remembered).name : 'Память пепла');
  }
  function closeMemory() {
    memoryModal.hidden = true;
    ritual.inert = false;
    memoryButton.focus();
  }
  function chooseMemory(id) {
    if (memoryModal.hidden || document.hidden ||
        (id!==null && !eligible.some(r=>r.id===id))) return;
    remembered = id;
    updateMemoryButton();
    closeMemory();
  }
  memoryButton.onclick = () => {
    if (ritual.hidden || memoryButton.hidden || document.hidden) return;
    const list=el('memory-options');
    list.innerHTML = '';
    for (const r of eligible) {
      const card=document.createElement('button');
      card.dataset.relic=r.id;
      card.setAttribute('aria-pressed',String(remembered===r.id));
      card.innerHTML = relicIcon(r)+'<span><strong>'+r.name+'</strong><small>'+r.desc+'</small></span>';
      card.onclick=()=>chooseMemory(r.id);
      list.appendChild(card);
    }
    ritual.inert = true;
    memoryModal.hidden = false;
    el('memory-back').focus();
  };
  el('memory-back').onclick=closeMemory;
  el('memory-clear').onclick=()=>chooseMemory(null);
  function takeMemory() {
    const result=remembered;
    remembered=null;
    updateMemoryButton();
    return result;
  }
  function warning(id, status) {
    const node=el(id);
    node.hidden = !status;
    node.textContent = messages[status] || '';
  }
  function show(profile,status) {
    const last = profile.lastRun;
    const first = !profile.summoned;
    // Only discovered passives are eligible; the choice is never serialized.
    eligible = first ? [] : Relics.pool.filter(r=>!r.weapon && profile.relics.includes(r.id));
    if (!eligible.some(r=>r.id===remembered)) remembered=null;
    memoryModal.hidden=true;
    ritual.inert=false;
    updateMemoryButton();
    el('ritual-kicker').hidden = first;
    el('inscription').hidden = !first;
    if (!first) el('ritual-kicker').textContent = 'Попытка '+last.number+' · '+label[last.outcome];
    el('ritual-title').textContent = first ? 'Первый призыв' : 'Ритуал возвращения';
    el('invocation').hidden = !first;
    el('last-run').hidden = !last;
    el('interruption').hidden = last?.outcome !== 'interrupted';
    if (last) {
      const stats = {room:last.room, best:profile.bestRoom, kills:last.kills,
        bosses:last.bosses, ash:'+'+last.ash, bank:profile.ash};
      for (const [key,value] of Object.entries(stats)) el('result-'+key).textContent=String(value);
    }
    warning('ritual-warning',status);
    el('btn-summon').textContent = first ? 'Начать' : 'Восстановить тело';
    el('ritual-modal').hidden = false;
    el('btn-summon').focus();
    scene = first ? 'first' : 'return';
  }
  function paint() {
    if (!scene) return;
    drawRitual(el('ritual-art'),scene === 'first');
    scene = null;
  }
  return {show,paint,warning,takeMemory,closeMemory};
})();
