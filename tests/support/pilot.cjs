// A deterministic player for the full-run test. Observe once per 100 ms,
// send ordinary key events, never move actors or resolve combat here.
module.exports = function pilot({player: p, WORLD: world, document, attackReach}, send, {takeRelics=true}={}) {
  const held = new Set();
  let time = 0, lastJump = -10, lastAttack = -10, reading = 0;
  const hold = (code, state) => {
    if (!!state === held.has(code)) return;
    if (state) held.add(code);
    else held.delete(code);
    send(state ? 'keydown' : 'keyup', code);
  };
  function choose() {
    // Allow a moment to read the cards. The modal releases held keys.
    for (const code of held) hold(code, false);
    if (++reading < 12) return;
    reading = 0;
    const cards = Array.from(document.getElementById('cards-container').children);
    const preference = ['bell','cleaver','frost','shock','lantern','vamp','aegis','hammer','daggers','poise','spur','star'];
    const best = preference.find(id => cards.some(c => c.dataset.relic === id));
    const index = Math.max(0,cards.findIndex(c => c.dataset.relic === best));
    const code = 'Digit' + (index + 1);
    hold(code, true);
    hold(code, false);
  }
  return function think() {
    time++;
    if (document.getElementById('relic-modal').style.display === 'flex') return choose();
    const x = p.x + p.w/2, feet = p.y + p.h;
    let target = world.portal, nearest = Infinity;
    for (const e of world.enemies) {
      const distance = Math.hypot(e.x + e.w/2 - x, .72 * (e.y + e.h - feet));
      if (distance >= nearest) continue;
      nearest = distance;
      target = e;
    }
    const altar = world.shrine;
    const passing = Math.abs(altar.x - x) < 80 || (x < altar.x && target.x > altar.x + 70);
    if (takeRelics && !altar.used && nearest > 111 && (passing || !world.enemies.length)) target = altar;
    const dx = target.x + (target.w || 0)/2 - x;
    const dy = target.y + (target.h || 0) - feet;
    const dist = Math.abs(dx);
    const close = target.type && dist < attackReach(p) + 16 && Math.abs(dy) < 55;
    const prepare = close && target.state === 'windup' && target.timer < .38;
    const attack = close && !prepare && !p.ledgeGrab && !p.knockdown &&
      p.atkCd < .09 && p.parryWindow <= 0 && time - lastAttack >= 2;
    const move = attack || dist > Math.min((attackReach(p) + 8)*.7, 44) || Math.abs(dy) > 62;
    const jump = p.ledgeGrab || (p.grounded && time - lastJump >= 4 &&
      ((p.wallDir && p.wallDir === Math.sign(dx) && move) || (dy < -66 && dist < 82)));
    if (jump) lastJump = time;
    if (attack) lastAttack = time;
    hold('KeyA', move && dx < 0);
    hold('KeyD', move && dx > 0);
    hold('KeyS', p.grounded && dy > 65 && dist < 120);
    hold('Space', time - lastJump < 3);
    hold('KeyJ', attack);
    hold('KeyK', prepare && target.timer < .23 && p.parryCd <= 0);
    hold('KeyL', p.knockdown && p.dashCd <= 0);
    hold('KeyE', (takeRelics && !altar.used && Math.hypot(altar.x - x, altar.y - feet) < 65) ||
      (!world.enemies.length && Math.hypot(world.portal.x - x, world.portal.y - feet) < 70));
  };
};
