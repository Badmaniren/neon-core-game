const assert=require('node:assert/strict');

// Movement only. The caller removes enemies. Start at the real spawn and
// reach each tier without editing position, speed, equipment or cooldowns.
module.exports=function traverse(g,label) {
  const {player:p,input:i,WORLD:w,Physics:f}=g;
  const start=p.x+p.w/2;
  const ticks=()=>g.update(f.STEP);
  const feet=()=>p.y+p.h;
  const mid=()=>p.x+p.w/2;
  function until(done,action,what) {
    for(let n=0;n<600;n++) {
      if (done()) return;
      action();
      ticks();
    }
    assert.fail(label+' could not '+what+' at '+mid()+', '+feet());
  }
  function jump(y) {
    i.jumpBuffer=.16;
    i.jumpHeld=true;
    ticks();
    until(()=>p.grounded,()=>{},'land on tier '+y);
    i.jumpHeld=false;
    assert.equal(feet(),y,label+' missed a step');
  }
  function walk(x) {
    i.y=1;
    until(()=>p.grounded && feet()===w.FLOOR_Y && Math.abs(mid()-x)<18 && !p.vx,()=>{
      const dx=x-mid();
      i.x=Math.abs(dx)>Math.max(3,p.vx*p.vx/(2*2050)) ? Math.sign(dx) : 0;
    },'walk to '+x);
    i.x=i.y=0;
  }
  function vault(q,dir) {
    i.x=dir;
    i.y=1;
    until(()=>p.wallDir===dir && p.grounded,()=>{},'reach column '+q.x);
    i.y=0;
    i.jumpBuffer=.16;
    i.jumpHeld=true;
    until(()=>p.ledgeGrab,()=>{},'grip column '+q.x);
    assert.equal(p.ledgeGrab.cornerY,q.y,label);
    assert.equal(p.ledgeGrab.dir,dir,label);
    i.x=0;
    jump(q.y);
  }
  const route=[];
  const surfaces=w.platforms.slice(3);
  for (const q of surfaces) {
    if (q.type==='wall') route.push({x:q.x+q.w/2,wall:q});
    else if (q.y===w.FLOOR_Y-f.STEP_HEIGHT) {
      const upper=surfaces.find(a=>a.type==='plat' && a.y<q.y && a.x<q.x+q.w && a.x+a.w>q.x);
      const left=upper?Math.max(q.x,upper.x):q.x;
      const right=upper?Math.min(q.x+q.w,upper.x+upper.w):q.x+q.w;
      route.push({x:(left+right)/2,lower:q,upper});
    }
  }
  route.push({x:w.shrine.x,altar:true});
  route.sort((a,b)=>a.x-b.x);
  let visits=0;
  for (const dir of [1,-1]) {
    for (const point of dir===1 ? route : route.slice().reverse()) {
      if (point.wall) {
        vault(point.wall,dir);
        visits++;
      } else {
        walk(point.x);
        if (point.altar) {
          assert.ok(Math.hypot(w.shrine.x-mid(),w.shrine.y-feet())<75,label);
          continue;
        }
        jump(point.lower.y);
        visits++;
        if (point.upper) {
          jump(point.upper.y);
          visits++;
        }
      }
    }
    walk(dir===1?w.portal.x:start);
    if (dir===1) assert.ok(Math.hypot(w.portal.x-mid(),w.portal.y-feet())<85,label);
  }
  assert.equal(visits,surfaces.length*2,label);
  assert.equal(p.relics.length,0,label);
  return visits;
};
