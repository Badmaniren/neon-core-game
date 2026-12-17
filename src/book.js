// The book shares the exact pair preview used by the altar. Opening it
// never rolls another offer and never changes the state of combat.
function relicIcon(r) {
  return '<i class="relic-art" aria-hidden="true" style="background-position:'+(r.icon*100/11)+'% 0"></i>';
}

const RelicBook = (() => {
  const el=id=>document.getElementById(id);
  const modal=el('book-modal'), content=el('book-content');
  const links=el('book-links'), items=el('book-items');
  let opener=null, parent=null;
  const explanations = {
    daggers:'Скорость ударов выше. Кровотечение длится 3,5 с.',
    hammer:'Дальность +22. Взмахи на 18% дольше.',
    cleaver:'Дальность +18. Обычная скорость атак.',
    shock:'Молния достаёт на 260. Она также срабатывает при ударе по оглушённой цели.',
    vamp:'Можно взять трижды. Лечит и при победе с помощью реликвии.',
    poise:'При каждом выборе повышает и запас, и текущее здоровье.',
    spur:'Три вспышки за 1,2 с. Промах не тратит заряд. Нужен завершённый перекат.',
    frost:'Скорость погони падает вдвое. Следующий замах длится на 0,18 с дольше.',
    bell:'Эхо звучит через 0,38 с. Базовый радиус 110.',
    star:'Падение от 60 пикселей. Радиус растёт со 155 до 206, урон — со 165% до 265%.',
    aegis:'Каждое парирование восполняет щит. Если он поглотит удар целиком, ты устоишь.',
    lantern:'Одновременно горят до трёх огоньков. Огонёк не порождает новый.'
  };
  const tile = (r,on) => '<span class="book-icon'+(on?'':' absent')+'" data-relic="'+r.id+'">'+relicIcon(r)+'</span>';
  const group = (title,entries) => entries.length ?
    '<h2>'+title+'</h2><div class="book-grid">'+entries.join('')+'</div>' : '';

  function showLinks(offered) {
    const ready=[], unlocked=[], rest=[], partial=[];
    for (const link of Relics.links) {
      const a=Relics.byId.get(link.a), b=Relics.byId.get(link.b);
      const first=Relics.active(player,a.id), second=Relics.active(player,b.id);
      const active=!!player.links[link.id];
      const now=offered.some(r=>Relics.preview(player,r).gained.includes(link));
      const bucket=active?unlocked:now?ready:first||second?partial:rest;
      bucket.push('<article class="pair'+(active?' owned':now?' possible':'')+'"><div class="book-pair">'
        +tile(a,first)+tile(b,second)+'</div><div><strong>'+link.name+'</strong><small>'+a.name+' + '+b.name
        +'</small><p>'+link.desc+'</p></div></article>');
    }
    el('book-count').textContent=unlocked.length+' / '+Relics.links.length;
    return group('Можно собрать у алтаря',ready)+group('Активные связки',unlocked)
      +group('Не хватает одной реликвии',partial)+group('Другие связки',rest);
  }
  function showItems(offered) {
    const held=[],training=[],now=[],rest=[];
    for (const r of Relics.pool) {
      const active=Relics.active(player,r.id);
      const count=player.ranks[r.id]||0;
      const status=r.weapon ? active?'В руках':count?'Оружие заменено':'Оружие' : 'Реликвия';
      const bucket=active?held:count?training:offered.includes(r)?now:rest;
      bucket.push('<article class="item'+(active?' owned':'')+'">'+tile(r,active||offered.includes(r))
        +'<div><strong>'+r.name+(count>1?' ×'+count:'')+'</strong><small>'+status+'</small><p>'
        +r.desc+' '+explanations[r.id]+'</p></div></article>');
    }
    el('book-count').textContent=(held.length+training.length)+' / '+Relics.pool.length;
    const intro='<p class="book-note">Смена оружия сохраняет прибавки к урону и шансу крита. '
      +'Дальность, скорость и связки зависят от оружия в руках.</p>';
    return intro+group('Твой набор',held)+group('У алтаря',now)+group('Заменённое оружие',training)+group('Остальные реликвии',rest);
  }
  function page(pairs) {
    links.setAttribute('aria-pressed',String(pairs));
    items.setAttribute('aria-pressed',String(!pairs));
    const offered=pausedForModal ? Array.from(cardsContainer.children,c=>Relics.byId.get(c.dataset.relic)) : [];
    content.innerHTML=pairs ? showLinks(offered) : showItems(offered);
    content.scrollTop=0;
  }
  function open(button) {
    if (opener || !(pausedForModal || paused)) return;
    opener=button;
    parent=el(pausedForModal?'relic-modal':'pause-modal');
    parent.inert=true;
    modal.hidden=false;
    page(pausedForModal || !!Object.keys(player.links).length);
    el('book-back').focus();
  }
  function close() {
    if (!opener) return false;
    parent.inert=false;
    modal.hidden=true;
    opener.focus();
    opener=parent=null;
    return true;
  }
  for(const id of ['altar-book','pause-book']) {
    const button=el(id);
    button.onclick=()=>open(button);
  }
  el('book-back').onclick=close;
  links.onclick=()=>page(true);
  items.onclick=()=>page(false);
  return { get shown(){return !!opener;}, close };
})();
