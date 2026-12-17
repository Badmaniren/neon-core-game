// Each relic has one stable ID. Weapon training is permanent for the run,
// but reach, speed, on-hit behaviour and links follow the equipped weapon.
const Relics = (() => {
  const pool = [
    { id:'daggers', name:'Клинки Ворона', weapon:'daggers', color:'#a8e6ff',
      desc:'Быстрые удары и кровотечение. Шанс крита растёт на 15 п. п.',
      available:p => p.weaponRelic!=='daggers' || p.critChance<1 },
    { id:'hammer', name:'Молот Титана', weapon:'hammer', color:'#ff9d2e',
      desc:'Урон +14. Тяжёлые удары могут обезоружить и сбить врага с ног.' },
    { id:'cleaver', name:'Клеймор палача', weapon:'greatsword', color:'#f5efe6',
      desc:'Урон +9. Длинный клинок задевает несколько целей одним взмахом.' },
    { id:'shock', name:'Грозовой пепел',
      desc:'Парирование и третий удар бьют соседних врагов цепной молнией.' },
    { id:'vamp', name:'Кровавый клык',
      desc:'Каждый поверженный враг восстанавливает 8 здоровья.',
      available:p => p.vampOnKill<24 },
    { id:'poise', name:'Корни скалы',
      desc:'Здоровье +35. Промах в конце серии больше не лишает равновесия.' },
    { id:'spur', name:'Шпора искр',
      desc:'После переката есть 1,4 с, чтобы поджечь врага ударом.' },
    { id:'frost', name:'Сердце инея',
      desc:'Второй удар на 3 с замедляет погоню и удлиняет замах врага.' },
    { id:'bell', name:'Колокол сумерек',
      desc:'После третьего удара эхо вновь бьёт по месту попадания.' },
    { id:'star', name:'Осколок звезды',
      desc:'Удар с высоты сильнее и шире. В прыжке зажми вниз и ударь.' },
    { id:'aegis', name:'Обет стража',
      desc:'Парирование даёт щит на 14 урона до конца зала.' },
    { id:'lantern', name:'Фонарь душ',
      desc:'После победы огонёк 5 с ищет следующего врага и бьёт его.' }
  ];
  const byId = new Map(pool.map(r=>[r.id,r]));
  const links = [
    ['steam','spur','frost','Белый пар','Огонь и иней на одной цели взрываются и бьют по площади.'],
    ['cinder','spur','daggers','Двойной ожог','Кинжалы удваивают урон горения.'],
    ['meteor','spur','star','Метеор','Удар с высоты поджигает всех задетых врагов.'],
    ['crystal','bell','frost','Хрустальный звон','Эхо разбивает иней, нанося двойной урон.'],
    ['winter','shock','frost','Зимняя гроза','Цепная молния покрывает врагов инеем.'],
    ['chord','bell','cleaver','Дальний звон','Клеймор увеличивает радиус эха со 110 до 175.'],
    ['toll','bell','star','Второй раскат','Удар с высоты тоже вызывает эхо.'],
    ['rift','star','hammer','Разлом','От места удара с высоты по земле бегут две волны.'],
    ['overflow','vamp','aegis','Алая клятва','Излишек лечения наполняет щит.'],
    ['bastion','aegis','poise','Бастион','Парирование даёт щит на 26 урона вместо 14.'],
    ['watch','aegis','lantern','Дозор','При парировании загорается ещё один огонёк.'],
    ['arc','lantern','shock','Блуждающий ток','Огонёк бьёт молнией ещё одного врага поблизости.'],
    ['feast','lantern','vamp','Огонь жизни','Попадание огонька возвращает 4 здоровья.']
  ].map(([id,a,b,name,desc])=>({id,a,b,name,desc}));

  function active(p, id, choice) {
    if (byId.get(id).weapon) return (choice?.weapon ? choice.id : p.weaponRelic)===id;
    return choice?.id===id || p.ranks[id]>0;
  }
  function preview(p, choice) {
    const gained = [], lost = [];
    for (const link of links) {
      const willHave = active(p,link.a,choice) && active(p,link.b,choice);
      if (willHave && !p.links[link.id]) gained.push(link);
      if (!willHave && p.links[link.id]) lost.push(link);
    }
    return { gained, lost };
  }

  function apply(p, r) {
    if (!r.available(p)) return false;
    const {gained,lost} = preview(p,r);
    for (const link of gained) p.links[link.id] = true;
    for (const link of lost) delete p.links[link.id];
    p.ranks[r.id] = (p.ranks[r.id] || 0)+1;
    p.relics.push(r.name);
    if (r.weapon) {
      p.weaponRelic = r.id;
      p.weaponType = r.weapon;
      p.atkSpeedMult = r.id==='daggers' ? .62 : r.id==='hammer' ? 1.18 : 1;
      p.rangeBonus = r.id==='hammer' ? 22 : r.id==='cleaver' ? 18 : 0;
      p.swordColor = r.color;
      if (r.id==='daggers') p.critChance = Math.min(1, Math.round((p.critChance+.15)*100)/100);
      else p.dmg += r.id==='hammer' ? 14 : 9;
      // Never finish a queued sword strike with a different weapon's stats.
      if (p.comboStep && !p.downSmash) {
        p.atkTimer = p.comboWindow = p.comboStep = 0;
        p.swing = null;
        p.atkHitChecked = true;
      }
    } else if (r.id==='shock') p.chainLightning=true;
    else if (r.id==='vamp') p.vampOnKill+=8;
    else if (r.id==='poise') {
      p.noOverswing = true;
      p.maxHp+=35;
      p.hp+=35;
    }
    return {gained,lost};
  }

  for (const [icon,r] of pool.entries()) {
    r.icon = icon;
    r.available ||= r.weapon || r.id==='poise' ? () => true : p => !p.ranks[r.id];
    r.apply = p => apply(p,r);
  }
  function offer(p, random=Math.random) {
    const options = pool.filter(r=>r.available(p));
    const cards = [];
    function draw(list) {
      if (!list.length) return;
      const pick = list[Math.floor(random()*list.length)];
      options.splice(options.indexOf(pick),1);
      cards.splice(Math.floor(random()*(cards.length+1)),0,pick);
    }
    // Guarantee one new combination when possible. At the first altar
    // the player can always choose between a weapon and two passives.
    if (!p.relics.length) {
      draw(options.filter(r=>r.weapon));
      draw(options.filter(r=>!r.weapon));
      draw(options.filter(r=>!r.weapon));
    } else {
      draw(options.filter(r=>preview(p,r).gained.length));
      if (!cards.some(r=>!r.weapon)) draw(options.filter(r=>!r.weapon));
    }
    while (cards.length<3 && options.length) draw(options);
    return cards;
  }
  return { pool, byId, links, active, preview, offer };
})();
const RELIC_POOL = Relics.pool;
window.RELIC_POOL = RELIC_POOL;
