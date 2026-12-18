// Profile and the last confirmed room form one atomic record. An unfinished
// fight never enters storage. Both slots can be read independently offline.
const ProgressStore = (() => {
  const VERSION = 1;
  const primary = 'ashen.progress';
  const backup = primary + '.backup';
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const id = s => typeof s === 'string' && /^[a-zA-Z0-9._:-]{1,128}$/.test(s);
  const registry = a => Array.isArray(a) && a.every(id) && new Set(a).size === a.length;

  function empty() {
    return {
      version: VERSION, revision: 0,
      profile: {
        summoned:false, started:0, completed:0, deaths:0, victories:0, interrupted:0,
        bestRoom:0, kills:0, bosses:0, totalAsh:0, ash:0,
        relics:[], links:[], lastRun:null
      },
      checkpoint:null
    };
  }

  // Project only stable values. Extra fields, object references and transient
  // state must not leak into a later round-trip.
  function summary(value, number, bestRoom, finished) {
    if (!value || !id(value.id) || !number || value.number !== number) return null;
    const {room, clearedRoom, kills, bosses, ash, timeMs} = value;
    if (![room,clearedRoom,kills,bosses,ash,timeMs].every(count) || room < 1 ||
        room > bestRoom || clearedRoom > room || bosses > kills) return null;
    const result = {id:value.id, number, room, clearedRoom, kills, bosses, ash, timeMs};
    if (finished) {
      if (!['death','victory','interrupted'].includes(value.outcome)) return null;
      result.outcome = value.outcome;
    }
    return result;
  }

  function validate(record) {
    if (record?.version !== VERSION || !count(record.revision) || !record.profile) return null;
    const p = record.profile;
    const {started, completed, deaths, victories, interrupted, bestRoom, kills, bosses, totalAsh, ash} = p;
    if (![started,completed,deaths,victories,interrupted,bestRoom,kills,bosses,totalAsh,ash].every(count) ||
        p.summoned !== (started > 0) || !!started !== !!bestRoom ||
        completed !== deaths + victories || bosses > kills || ash > totalAsh ||
        !registry(p.relics) || !registry(p.links)) return null;

    const active = record.checkpoint !== null;
    const ended = completed + interrupted;
    if (started !== ended + Number(active) || (!ended && (kills || totalAsh)) ||
        (!started && (p.relics.length || p.links.length))) return null;
    const checkpoint = active ? summary(record.checkpoint,started,bestRoom,false) : null;
    const lastRun = ended ? summary(p.lastRun,ended,bestRoom,true) : null;
    if (active && !checkpoint || !ended && p.lastRun !== null || ended && !lastRun) return null;
    if (lastRun && (lastRun.id === checkpoint?.id || lastRun.ash > totalAsh ||
        lastRun.kills > kills || lastRun.bosses > bosses ||
        !(lastRun.outcome === 'death' ? deaths : lastRun.outcome === 'victory' ? victories : interrupted))) return null;

    return {
      version:VERSION, revision:record.revision, checkpoint,
      profile:{summoned:p.summoned, started, completed, deaths, victories, interrupted,
        bestRoom, kills, bosses, totalAsh, ash, relics:p.relics.slice(), links:p.links.slice(), lastRun}
    };
  }

  // Each reader returns the current schema. A future reader for an older
  // version must migrate it before the result can replace either slot.
  const readers = new Map([[1,validate]]);
  function decode(raw) {
    if (raw === null) return {};
    try {
      const record = JSON.parse(raw);
      if (record?.version > VERSION) return {newer:true};
      const read = readers.get(record?.version);
      if (read) return {data:read(record)};
    } catch { /* Invalid JSON. The other slot may still be valid. */ }
    return {};
  }

  function open(connect = () => window.localStorage) {
    let storage, original, mirror, status = '';
    let data = empty();
    const store = {get data() { return data; }, get status() { return status; }, save};
    try {
      storage = connect();
      original = storage.getItem(primary);
      mirror = storage.getItem(backup);
    } catch {
      status = 'memory';
      return store;
    }
    const a = decode(original), b = decode(mirror);
    if (a.newer || b.newer) {
      status = 'newer';
    } else if (a.data || b.data) {
      const recovered = b.data && (!a.data || b.data.revision > a.data.revision);
      data = recovered ? b.data : a.data;
      if (recovered || !b.data || b.data.revision !== data.revision) save();
    } else if (original !== null || mirror !== null) {
      status = 'damaged';
    }
    return store;

    function save() {
      if (['memory','newer','damaged','conflict'].includes(status)) return false;
      const clean = validate({...data, revision:data.revision+1});
      if (!clean) {
        status = 'invalid';
        return false;
      }
      const text = JSON.stringify(clean);
      let written = false;
      try {
        // Another tab or a newer build may have updated either slot.
        if (storage.getItem(primary) !== original || storage.getItem(backup) !== mirror) {
          status = 'conflict';
          return false;
        }
        // Never erase a slot first. Quota errors leave its previous value
        // intact. Publish the entire attempt settlement before mirroring it.
        storage.setItem(primary,text);
        if (storage.getItem(primary) !== text) throw Error('Profile write not confirmed');
        original = text;
        data.revision = clean.revision;
        written = true;
        storage.setItem(backup,text);
        if (storage.getItem(backup) !== text) throw Error('Backup write not confirmed');
        mirror = text;
        status = '';
        return true;
      } catch {
        status = written ? 'backup' : 'write';
        return false;
      }
    }
  }
  return {open, primary, backup, version:VERSION};
})();
