// Run upgrades survive the door. Kinematic and action state never does.
function newRun() {
  return {
    noOverswing: false,
    weaponType: 'greatsword',
    moveSpeed: 310,
    hp: 100, maxHp: 100,
    dmg: 28,
    critChance: 0.15,
    vampOnKill: 0,
    rangeBonus: 0,
    chainLightning: false,
    swordColor: '#dce6ff',
    atkSpeedMult: 1.0,
    souls: 0,
    ranks: {},
    links: {},
    weaponRelic: null,
    relics: []
  };
}

// The combat code owns the live build on player. Only the counters below
// cross a process restart. In particular, a checkpoint never resumes a fight.
const Attempts = (() => {
  function token() {
    // IDs must not consume the generator's seeded sequence.
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return Date.now().toString(36);
  }

  function create(store, player) {
    const {data} = store;
    const profile = data.profile;
    let current = null;
    let cleared = false;

    function snapshot() {
      const {id,number,reached,clearedRoom,kills,bosses,ash,seconds} = current;
      return {id,number,room:reached,clearedRoom,kills,bosses,ash,timeMs:Math.round(seconds*1000)};
    }

    function begin() {
      if (current || data.checkpoint) return false;
      const number = ++profile.started;
      profile.summoned = true;
      profile.bestRoom = Math.max(profile.bestRoom,1);
      Object.assign(player,newRun());
      // Share the existing equipment, ranks and active links. Avoid a second
      // mutable copy that could diverge when weapons are replaced.
      current = {
        id:number+'-'+token(), number, room:1, reached:1, clearedRoom:0,
        seconds:0, kills:0, bosses:0,
        get ash() { return player.souls; },
        get relics() { return player.ranks; },
        get links() { return player.links; },
        get weapon() { return player.weaponType; }
      };
      cleared = false;
      data.checkpoint = snapshot();
      store.save();
      return true;
    }

    function enter(room) {
      if (!current) return;
      cleared = false;
      if (current.room === room) return;
      current.room = room;
      current.reached = Math.max(current.reached,room);
      profile.bestRoom = Math.max(profile.bestRoom,room);
      // The room reached is known. Its rewards aren't confirmed yet.
      data.checkpoint.room = current.reached;
      store.save();
    }

    function confirm() {
      if (!current || cleared) return;
      current.clearedRoom = current.room;
      cleared = true;
      data.checkpoint = snapshot();
      store.save();
    }

    function earn(ash, enemyType) {
      if (!current || player.hp <= 0) return false;
      if (enemyType) {
        current.kills++;
        if (enemyType === 'boss') current.bosses++;
      }
      player.souls += ash;
      // A barrel can drop ash after the last enemy has already died.
      if (cleared) {
        data.checkpoint = snapshot();
        store.save();
      }
      return true;
    }

    function discover(id, gained) {
      if (!current) return;
      const {relics,links} = profile;
      const count = relics.length + links.length;
      if (!relics.includes(id)) relics.push(id);
      for (const link of gained) if (!links.includes(link.id)) links.push(link.id);
      // Discoveries are immediate, even in an unfinished room. Keep its
      // unconfirmed ash and kills out of the existing checkpoint.
      if (count !== relics.length + links.length) store.save();
    }

    function settle(summary, outcome) {
      if (!summary || data.checkpoint?.id !== summary.id || profile.lastRun?.id === summary.id) return false;
      if (outcome === 'interrupted') profile.interrupted++;
      else {
        profile.completed++;
        if (outcome === 'death') profile.deaths++;
        else profile.victories++;
      }
      profile.kills += summary.kills;
      profile.bosses += summary.bosses;
      profile.ash += summary.ash;
      profile.totalAsh += summary.ash;
      profile.lastRun = {...summary,outcome};
      // Settlement is one replacement. No state where a paid attempt can
      // remain open survives an interrupted write.
      data.checkpoint = null;
      current = null;
      store.save();
      return true;
    }

    function finish(id, outcome) {
      if (!current || current.id !== id || !['victory','death'].includes(outcome)) return false;
      return settle(snapshot(),outcome);
    }

    if (data.checkpoint) settle(data.checkpoint,'interrupted');
    return {get current() {return current;}, profile, begin, enter, confirm, earn, discover, finish};
  }
  return {create};
})();
