// The book shares the exact pair preview used by the altar. Opening it
// never rolls another offer and never changes the state of combat.
function relicIcon(r) {
  return '<i class="relic-art" aria-hidden="true" style="background-position:'+(r.icon*100/(Relics.pool.length-1))+'% 0"></i>';
}
function discoveryMark(id, pair=false) {
  const known = pair ? attempts.profile.links : attempts.profile.relics;
  if (!known.includes(id)) return '';
  return '<svg class="discovered" role="img" aria-label="'+(pair?'Связка открыта':'Реликвия найдена')
    +'"><use href="#i-found"/></svg>';
}

const RelicBook = (() => {
  const el=id=>document.getElementById(id);
  const modal=el('book-modal'), content=el('book-content');
  const links=el('book-links'), items=el('book-items');
  let opener=null, parent=null;
  const {rules,seconds}=Relics;
  const {daggers,shock,spur,frost,bell,star,lantern}=rules;
  const percent=n=>Math.round(n*100)+'%';
  const explanations={
    daggers:'Обычное кровотечение длится '+seconds(daggers.bleed)+'. Глубокие раны не заживают.',
    hammer:'Призраки и босс не роняют оружие и не получают переломов.',
    shock:'Дальность молнии '+shock.reach+' пикс. Удар по оглушённой цели тоже вызывает разряд.',
    vamp:'Лечение действует и при победе с помощью реликвии.',
    poise:'Каждый выбор повышает и запас, и текущее здоровье.',
    spur:'Заверши перекат. Промах не тратит заряд. Ожог срабатывает '+spur.ticks+' раза за '+seconds(spur.ticks*spur.interval)+'.',
    frost:'Под инеем скорость погони падает до '+percent(frost.speed)+', каждый новый замах дольше на '+seconds(frost.windup)+'.',
    bell:'Через '+seconds(bell.delay)+' эхо бьёт вокруг первой цели. Базовый радиус '+bell.reach+' пикс.',
    star:'Нужно упасть в ударе хотя бы на '+star.height+' пикс. Радиус '+star.reach+' → '+star.boostedReach+' пикс., урон '+percent(star.damage)+' → '+percent(star.boostedDamage)+'.',
    aegis:'Если щит поглотит удар целиком, ты устоишь.',
    lantern:'Лимит огоньков — '+lantern.limit+'. Огонёк не порождает новый.'
  };
  function details(r,offered) {
    let text=Relics.description(player,r,offered);
    if (r.weapon) {
      const style=WEAPONS[r.weapon], stats=rules[r.id];
      text+=' Первый взмах длится '+Math.round(style.duration[0]*stats.speed*1000)+' мс, дальность '+(style.reach[0]+stats.reach)+' пикс.';
    }
    if (explanations[r.id]) text+=' '+explanations[r.id];
    return text;
  }
  const tile = (r,on) => '<span class="book-icon'+(on?'':' absent')+'" data-relic="'+r.id+'">'+relicIcon(r)+'</span>';
  const group = (title,entries) => entries.length ?
    '<h2>'+title+'</h2><div class="book-grid">'+entries.join('')+'</div>' : '';

  function showLinks(offered) {
    const ready=[], unlocked=[], rest=[], partial=[];
    const changes=offered.map(r=>({name:r.name,...Relics.preview(player,r)}));
    for (const link of Relics.links) {
      const a=Relics.byId.get(link.a), b=Relics.byId.get(link.b);
      const first=Relics.active(player,a.id), second=Relics.active(player,b.id);
      const active=!!player.links[link.id];
      const now=changes.some(c=>c.gained.includes(link));
      const breaks=changes.filter(c=>c.lost.includes(link)).map(c=>c.name);
      const warning=breaks.length ? '<small class="lost">Связка исчезнет при выборе · '+breaks.join(' / ')+'</small>' : '';
      const bucket=active?unlocked:now?ready:first||second?partial:rest;
      bucket.push('<article class="pair'+(active?' owned':now?' possible':'')+'" data-link="'+link.id+'"><div class="book-pair">'
        +tile(a,first)+tile(b,second)+'</div><div>'+discoveryMark(link.id,true)+'<strong>'+link.name+'</strong><small>'+a.name+' + '+b.name
        +'</small><p>'+link.desc+'</p>'+warning+'</div></article>');
    }
    el('book-count').textContent=unlocked.length+' / '+Relics.links.length;
    return group('Можно собрать у алтаря',ready)+group('Активные связки',unlocked)
      +group('Не хватает одной реликвии',partial)+group('Другие связки',rest);
  }
  function showItems(offered) {
    const held=[],training=[],now=[],rest=[];
    // Keep the three cards in altar order, even for repeat offers.
    for (const r of [...offered,...Relics.pool.filter(r=>!offered.includes(r))]) {
      const active=Relics.active(player,r.id);
      const choice=offered.includes(r);
      const count=player.ranks[r.id]||0;
      const status=r.weapon ? active?'В руках':count?'Оружие заменено':'Оружие' : 'Реликвия';
      const bucket=choice?now:active?held:count?training:rest;
      const tag=choice?' data-offer="'+r.id+'"':'';
      const rank=Relics.rankText(player,r,choice);
      bucket.push('<article class="item'+(active?' owned':'')+'"'+tag+'>'+tile(r,active||choice)
        +'<div>'+discoveryMark(r.id)+'<strong>'+r.name+rank+'</strong><small>'+status+'</small><p>'
        +details(r,choice)+'</p></div></article>');
    }
    el('book-count').textContent=Object.keys(player.ranks).length+' / '+Relics.pool.length;
    const intro='<p class="book-note">Смена оружия сохраняет прибавки к урону и шансу крита. '
      +'Дальность, скорость и связки зависят от оружия в руках.</p>';
    return intro+group('У алтаря',now)+group('Твой набор',held)+group('Заменённое оружие',training)+group('Остальные реликвии',rest);
  }
  function page(pairs) {
    links.setAttribute('aria-pressed',String(pairs));
    items.setAttribute('aria-pressed',String(!pairs));
    const registry=pairs ? Relics.links : Relics.pool;
    const known=pairs ? attempts.profile.links : attempts.profile.relics;
    const found=registry.filter(r=>known.includes(r.id)).length;
    el('book-known').textContent=(pairs?'Открыто ':'Найдено ')+found+'/'+registry.length;
    el('book-current').textContent=pairs?'Активно':'За забег';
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
