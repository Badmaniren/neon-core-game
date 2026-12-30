// Each relic has one stable ID. Weapon training is permanent for the run,
// but reach, speed, on-hit behaviour and links follow the equipped weapon.
const Relics = (() => {
  // The card, guide, combat and effects use the same units (seconds and world pixels).
  const rules = {
    daggers:{speed:.62,reach:0,critical:15,bleed:3.5},
    hammer:{speed:1.18,reach:22,damage:14},
    cleaver:{speed:1,reach:18,damage:9},
    shock:{reach:260},
    vamp:{gain:8,limit:24},
    poise:{hp:35},
    spur:{window:1.4,ticks:3,interval:.4},
    frost:{duration:3,speed:.5,windup:.18},
    bell:{delay:.38,reach:110,chord:175},
    star:{height:60,reach:155,boostedReach:206,damage:1.65,boostedDamage:2.65},
    aegis:{limit:14,bastion:26},
    lantern:{limit:3,life:5,feast:4},
    steam:{reach:108}
  };
  const seconds = value => Number(value.toFixed(3)).toString().replace('.',',')+' с';
  const crit = p => Math.round(p.critChance*100);
  const nextCrit = p => Math.min(100,crit(p)+rules.daggers.critical);
  const nextVamp = p => Math.min(rules.vamp.limit,p.vampOnKill+rules.vamp.gain);
  const shieldText = cap => 'Парирование восполняет щит до '+cap+'. Щит действует до конца зала.';
  const pool = [
    { id:'daggers', name:'Клинки Ворона', weapon:'daggers', color:'#a8e6ff',
      desc:'Быстрые удары и кровотечение. Крит +'+rules.daggers.critical+' п. п. до 100%.',
      available:p => p.weaponRelic!=='daggers' || p.critChance<1 },
    { id:'hammer', name:'Молот Титана', weapon:'hammer', color:'#ff9d2e',
      desc:'Урон +'+rules.hammer.damage+'. Может обезоружить врага и сломать ему ногу.' },
    { id:'cleaver', name:'Клеймор палача', weapon:'greatsword', color:'#f5efe6',
      desc:'Урон +'+rules.cleaver.damage+'. Длинный клинок задевает несколько целей одним взмахом.' },
    { id:'shock', name:'Грозовой пепел',
      desc:'Парирование и третий удар бьют соседних врагов цепной молнией.' },
    { id:'vamp', name:'Кровавый клык',
      desc:'Каждый выбор даёт ещё '+rules.vamp.gain+' здоровья за победу, до '+rules.vamp.limit+'.',
      available:p => p.vampOnKill<rules.vamp.limit },
    { id:'poise', name:'Корни скалы',
      desc:'Здоровье +'+rules.poise.hp+'. Промах в конце серии больше не лишает равновесия.' },
    { id:'spur', name:'Шпора искр',
      desc:'После переката есть '+seconds(rules.spur.window)+', чтобы поджечь врага ударом.' },
    { id:'frost', name:'Сердце инея',
      desc:'Второй удар на '+seconds(rules.frost.duration)+' замедляет погоню и удлиняет замах врага.' },
    { id:'bell', name:'Колокол сумерек',
      desc:'После третьего удара эхо вновь бьёт по месту попадания.' },
    { id:'star', name:'Осколок звезды',
      desc:'Удар с высоты сильнее и шире. В прыжке зажми вниз и ударь.' },
    { id:'aegis', name:'Обет стража',
      desc:shieldText(rules.aegis.limit) },
    { id:'lantern', name:'Фонарь душ',
      desc:'После победы огонёк ищет цель до '+seconds(rules.lantern.life)+' и бьёт её один раз.' }
  ];
  const byId = new Map(pool.map(r=>[r.id,r]));
  const links = [
    ['steam','spur','frost','Белый пар','Огонь и иней на одной цели взрываются и бьют по площади.'],
    ['cinder','spur','daggers','Двойной ожог','Кинжалы удваивают урон горения.'],
    ['meteor','spur','star','Метеор','Удар с высоты поджигает всех задетых врагов.'],
    ['crystal','bell','frost','Хрустальный звон','Эхо разбивает иней, нанося двойной урон.'],
    ['winter','shock','frost','Зимняя гроза','Цепная молния покрывает врагов инеем.'],
    ['chord','bell','cleaver','Дальний звон','Клеймор увеличивает радиус эха со '+rules.bell.reach+' до '+rules.bell.chord+'.'],
    ['toll','bell','star','Второй раскат','Удар с высоты тоже вызывает эхо.'],
    ['rift','star','hammer','Разлом','От места удара с высоты по земле бегут две волны.'],
    ['overflow','vamp','aegis','Алая клятва','Излишек лечения наполняет щит.'],
    ['bastion','aegis','poise','Бастион','Максимум щита растёт с '+rules.aegis.limit+' до '+rules.aegis.bastion+'.'],
    ['watch','aegis','lantern','Дозор','При парировании загорается ещё один огонёк.'],
    ['arc','lantern','shock','Блуждающий ток','Огонёк бьёт молнией ещё одного врага поблизости.'],
    ['feast','lantern','vamp','Огонь жизни','Попадание огонька возвращает '+rules.lantern.feast+' здоровья.']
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
  function rankText(p,r,offered) {
    const count=p.ranks[r.id]||0;
    if (offered && count) return ' ×'+count+' → ×'+(count+1);
    return count>1?' ×'+count:'';
  }
  function description(p,r,offered) {
    if (r.id==='daggers') {
      if (!offered) return r.desc+' Сейчас '+crit(p)+'%.';
      const chance=crit(p)===100 ? 'уже 100%' : crit(p)+'% → '+nextCrit(p)+'%';
      return 'Быстрые удары и кровотечение. Шанс крита '+chance+'.';
    }
    if (r.id==='vamp') {
      if (offered) return 'Лечение за каждого поверженного врага '+p.vampOnKill+' → '+nextVamp(p)+'.';
      if (p.vampOnKill) return 'Каждый поверженный враг возвращает '+p.vampOnKill+' здоровья. Предел — '+rules.vamp.limit+'.';
    }
    if (r.id==='aegis' && p.ranks.poise) return shieldText(rules.aegis.bastion);
    return r.desc;
  }

  // Only a successful acquisition on the live character raises this event.
  // Previews and hypothetical builds must never change the collection.
  const observers = new WeakMap();
  function onAcquire(p, listener) { observers.set(p, listener); }
  function apply(p, r) {
    if (!r.available(p)) return false;
    const {gained,lost} = preview(p,r);
    for (const link of gained) p.links[link.id] = true;
    for (const link of lost) delete p.links[link.id];
    p.ranks[r.id] = (p.ranks[r.id] || 0)+1;
    p.relics.push(r.name);
    if (r.weapon) {
      const weapon=rules[r.id];
      p.weaponRelic = r.id;
      p.weaponType = r.weapon;
      p.atkSpeedMult = weapon.speed;
      p.rangeBonus = weapon.reach;
      p.swordColor = r.color;
      if (r.id==='daggers') p.critChance = nextCrit(p)/100;
      else p.dmg += weapon.damage;
      // Never finish a queued sword strike with a different weapon's stats.
      if (p.comboStep && !p.downSmash) {
        p.atkTimer = p.comboWindow = p.comboStep = 0;
        p.swing = null;
        p.atkHitChecked = true;
      }
    } else if (r.id==='shock') p.chainLightning=true;
    else if (r.id==='vamp') p.vampOnKill=nextVamp(p);
    else if (r.id==='poise') {
      p.noOverswing = true;
      p.maxHp+=rules.poise.hp;
      p.hp+=rules.poise.hp;
    }
    observers.get(p)?.(r.id,gained);
    return {gained,lost};
  }

  for (const [icon,r] of pool.entries()) {
    r.icon = icon;
    r.available ||= r.weapon || r.id==='poise' ? () => true : p => !p.ranks[r.id];
    r.apply = p => apply(p,r);
  }
  function offer(p, random=Math.random, memory=null) {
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
      const recalled = options.find(r=>!r.weapon && r.id===memory);
      draw(recalled ? [recalled] : options.filter(r=>!r.weapon));
      draw(options.filter(r=>!r.weapon));
    } else {
      draw(options.filter(r=>preview(p,r).gained.length));
      if (!cards.some(r=>!r.weapon)) draw(options.filter(r=>!r.weapon));
    }
    while (cards.length<3 && options.length) draw(options);
    return cards;
  }
  return { pool, byId, links, rules, seconds, active, preview, offer, rankText, description, onAcquire };
})();
const RELIC_POOL = Relics.pool;
window.RELIC_POOL = RELIC_POOL;
