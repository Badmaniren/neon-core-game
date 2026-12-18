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
  function warning(id, status) {
    const node=el(id);
    node.hidden = !status;
    node.textContent = messages[status] || '';
  }
  function show(profile,status) {
    const last = profile.lastRun;
    const first = !profile.summoned;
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
  return {show,paint,warning};
})();
