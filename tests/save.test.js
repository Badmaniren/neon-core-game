const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const storage = require('./support/storage.cjs');
const Save = vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/save.js'),'utf8')+'\nProgressStore');
const {primary,backup} = Save;
const load = db => Save.open(()=>db);

function record() {
  const s = load(storage());
  const data = s.data;
  Object.assign(data.profile,{summoned:true,started:1,bestRoom:2,relics:['frost','bell'],links:['crystal']});
  data.checkpoint = {id:'run-1',number:1,room:2,clearedRoom:1,ash:12,kills:1,bosses:0,timeMs:5500};
  return data;
}

test('first launch creates an independent empty profile without writing or touching settings',()=>{
  const db = storage({'ashen.feedback.v1':'{"sound":false}'});
  const first = load(db);
  assert.equal(first.data.version,Save.version);
  assert.equal(first.data.checkpoint,null);
  assert.equal(first.data.profile.lastRun,null);
  assert.equal(first.data.profile.summoned,false);
  assert.equal(first.data.profile.ash,0);
  assert.equal(first.data.profile.started,0);
  assert.equal(db.writes.length,0);
  first.data.profile.relics.push('frost');
  assert.equal(load(db).data.profile.relics.length,0);
  first.data.profile.relics.pop();
  assert.ok(first.save());
  assert.equal(db.getItem('ashen.feedback.v1'),'{"sound":false}');
  assert.deepEqual(db.writes,[primary,backup]);
});

test('both slots round-trip the same confirmed values without references to live actors',()=>{
  const db = storage(), s=load(db);
  Object.assign(s.data,record());
  s.data.profile.world={particles:[1,2]};
  s.data.checkpoint.player=s.data;
  assert.ok(s.save());
  assert.equal(db.getItem(primary),db.getItem(backup));
  const copy = load(db);
  assert.equal(copy.data.revision,1);
  assert.equal(copy.data.checkpoint.ash,12);
  assert.deepEqual([...copy.data.profile.relics],['frost','bell']);
  assert.ok(!db.getItem(primary).includes('player') && !db.getItem(primary).includes('particles'));
  assert.equal(db.writes.length,2,'a healthy reload does not write');
});

test('malformed, incomplete and inconsistent profiles recover from the last valid mirror',()=>{
  const valid=JSON.stringify(record());
  for(const damage of [
    ()=>'[',()=>'null',()=>'{ "version":1 }',
    r=>{delete r.profile.ash;},
    r=>{delete r.checkpoint;},
    r=>{r.profile.deaths=-1;},
    r=>{r.profile.started=1.5;},
    r=>{r.profile.bosses=1;},
    r=>{r.profile.ash='4';},
    r=>{r.profile.totalAsh=1e30;},
    r=>{r.profile.ash=3;},
    r=>{r.profile.links=[null];},
    r=>{r.profile.relics=['bell','bell'];},
    r=>{r.profile.summoned=1;},
    r=>{r.checkpoint.id='';},
    r=>{r.checkpoint.clearedRoom=4;},
    r=>{r.checkpoint.kills=-1;},
    r=>{r.checkpoint.timeMs=NaN;}
  ]){
    const value=record();
    const raw=damage(value)??JSON.stringify(value);
    const db=storage({[primary]:raw,[backup]:valid});
    const recovered=load(db);
    assert.equal(recovered.status,'',raw);
    assert.equal(recovered.data.checkpoint.ash,12);
    assert.equal(recovered.data.revision,1);
    assert.equal(db.getItem(primary),db.getItem(backup));
    assert.equal(load(db).data.revision,1);
  }
});

test('a later valid revision wins even if a stale primary still parses',()=>{
  const latest=record();
  latest.revision=7;
  latest.checkpoint.ash=62;
  const db=storage({[primary]:JSON.stringify(record()),[backup]:JSON.stringify(latest)});
  assert.equal(load(db).data.checkpoint.ash,62);
  assert.equal(load(db).data.revision,8);
});

test('unsupported future schemas and two damaged slots are never replaced',()=>{
  const future='{"version":42,"onlyInTheFuture":true}',valid=JSON.stringify(record());
  for(const [a,b,status] of [[future,valid,'newer'],[valid,future,'newer'],['bad','bad','damaged']]){
    const db=storage({[primary]:a,[backup]:b}),s=load(db);
    assert.equal(s.status,status);
    assert.equal(s.save(),false);
    assert.equal(db.writes.length,0);
    assert.equal(db.getItem(primary),a);
    assert.equal(db.getItem(backup),b);
  }
});

test('access and read errors leave a playable in-memory profile, without attempting a write',()=>{
  const deny=()=>{throw Error('SecurityError');};
  for(const connect of [deny,()=>null,()=>({getItem:deny,setItem:assert.fail})]){
    const s=Save.open(connect);
    assert.equal(s.status,'memory');
    Object.assign(s.data,record());
    assert.equal(s.save(),false);
    assert.equal(s.data.checkpoint.ash,12);
  }
});

test('failed or silently dropped writes never claim success or destroy a good copy',()=>{
  for(const fault of ['fail','ignore']) for(const slot of [primary,backup]){
    const db=storage(),s=load(db);
    Object.assign(s.data,record());
    assert.ok(s.save());
    const previous=db.getItem(backup);
    s.data.checkpoint.ash+=25;
    db[fault]=slot;
    assert.equal(s.save(),false);
    assert.equal(s.status,slot===primary?'write':'backup');
    assert.equal(db.getItem(backup),previous);
    if(slot===primary)assert.equal(db.getItem(primary),previous);
    db[fault]=null;
    assert.ok(s.save());
    assert.equal(s.status,'');
    assert.equal(load(db).data.checkpoint.ash,37);
  }
});

test('a confirmed primary survives loss of power before its backup is mirrored',()=>{
  const db=storage(),s=load(db);
  Object.assign(s.data,record());
  s.save();
  db.fail=backup;
  s.data.checkpoint.ash=37;
  assert.equal(s.save(),false);
  db.fail=null;
  assert.equal(load(db).data.checkpoint.ash,37);
  assert.equal(db.getItem(primary),db.getItem(backup));
});

test('invalid live values and stale sessions cannot overwrite a valid save',()=>{
  const db=storage(),a=load(db),b=load(db);
  assert.ok(a.save());
  const text=db.getItem(primary);
  a.data.profile.ash=-22;
  assert.equal(a.save(),false);
  assert.equal(a.status,'invalid');
  assert.equal(b.save(),false);
  assert.equal(b.status,'conflict');
  assert.equal(db.getItem(primary),text);
  assert.equal(db.getItem(backup),text);
});
