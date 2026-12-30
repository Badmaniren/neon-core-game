// Several input sources may hold the same action. Only release the one
// that actually ended (e.g. two fingers swapping places on Jump).
const input = {
  x: 0, y: 0, jumpHeld: false, jumpBuffer: 0, attackBuffer: 0, dashBuffer: 0, parryBuffer: 0,
  atkPressed: false, dashPressed: false, parryPressed: false, usePressed: false
};

const Controls = (() => {
  const buttons = {
    jump: 'btn-jmp', attack: 'btn-atk', dash: 'btn-dash', parry: 'btn-parry', use: 'btn-use'
  };
  const keys = {
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    KeyS: 'down', ArrowDown: 'down', KeyW: 'jump', Space: 'jump', ArrowUp: 'jump',
    KeyJ: 'attack', KeyK: 'parry', KeyL: 'dash', ShiftLeft: 'dash', KeyE: 'use'
  };
  const pressed = new Map();
  const zone = document.getElementById('stick-zone');
  const knob = document.getElementById('stick-knob');
  let stickId = null;

  function refresh() {
    const held = new Set(pressed.values());
    input.jumpHeld = held.has('jump');
    if (stickId === null) {
      input.x = Number(held.has('right')) - Number(held.has('left'));
      input.y = Number(held.has('down'));
    }
    for (const [action, id] of Object.entries(buttons)) {
      document.getElementById(id).classList.toggle('pressed', held.has(action));
    }
  }

  function press(source, action) {
    if (pressed.has(source)) return;
    pressed.set(source, action);
    if (action === 'jump') input.jumpBuffer = 0.16;
    if (action === 'attack') input.atkPressed = true;
    if (action === 'dash') input.dashPressed = true;
    if (action === 'parry') input.parryPressed = true;
    if (action === 'use') input.usePressed = true;
    refresh();
  }

  function release(source) {
    if (source === stickId) {
      stickId = null;
      knob.style.transform = 'translate(-50%, -50%)';
      refresh();
    } else if (pressed.delete(source)) {
      refresh();
    }
  }

  function clearActions() {
    input.jumpBuffer = input.attackBuffer = input.dashBuffer = input.parryBuffer = 0;
    input.atkPressed = input.dashPressed = input.parryPressed = input.usePressed = false;
  }

  function clear() {
    pressed.clear();
    if (stickId !== null) release(stickId);
    else refresh();
    clearActions();
  }

  function moveStick(e) {
    if (e.pointerId !== stickId) return;
    const rect = zone.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const radius = Math.max(1, rect.width * 0.30);
    const length = Math.max(radius, Math.hypot(dx, dy));
    const x = dx / length, y = dy / length;
    knob.style.transform = `translate(calc(-50% + ${x * radius}px), calc(-50% + ${y * radius}px))`;
    input.x = Math.sign(x) * Math.max(0, Math.min(1, (Math.abs(x) - 0.16) / 0.67));
    // A diagonal run must not accidentally send the player through a platform.
    const threshold = input.y === Math.sign(y) ? 0.55 : y > 0 ? 0.77 : 0.67;
    input.y = Math.abs(y) >= threshold ? Math.sign(y) : 0;
  }

  function install({ active, pause, select }) {
    function capture(element, action) {
      element.addEventListener('pointerdown', e => {
        if (!active() || e.button !== 0 || (action === 'stick' && stickId !== null)) return;
        e.preventDefault();
        element.setPointerCapture(e.pointerId);
        if (action === 'stick') {
          stickId = e.pointerId;
          moveStick(e);
        } else press(e.pointerId, action);
      });
      element.addEventListener('lostpointercapture', e => release(e.pointerId));
    }

    capture(zone, 'stick');
    for (const [action, id] of Object.entries(buttons)) capture(document.getElementById(id), action);
    window.addEventListener('pointermove', moveStick);
    window.addEventListener('pointerup', e => release(e.pointerId));
    window.addEventListener('pointercancel', e => release(e.pointerId));
    window.addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (!document.getElementById('memory-modal').hidden) {
        if (e.code==='Escape') { e.preventDefault(); Ritual.closeMemory(); }
        return; // Native buttons own keyboard activation while choosing memory.
      }
      if (e.target?.id==='btn-memory') return;
      if (Assets.ready && !document.getElementById('ritual-modal').hidden &&
          ['Enter','NumpadEnter','Space'].includes(e.code)) {
        e.preventDefault();
        if (!e.repeat) document.getElementById('btn-summon').click();
        return;
      }
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        pause();
        return;
      }
      if (e.code.startsWith('Digit') && !active()) select(Number(e.key) - 1);
      if (!keys[e.code] || !active()) return;
      e.preventDefault();
      press(e.code, keys[e.code]);
    });
    window.addEventListener('keyup', e => release(e.code));
    window.addEventListener('blur', () => pause(true));
    window.addEventListener('pagehide', () => pause(true));
    // Capacitor forwards Activity.onPause to document. HOME may suspend
    // the WebView without either blur or a visibility change.
    document.addEventListener('pause', () => pause(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
    document.getElementById('btn-pause').addEventListener('click', () => pause(true));
    document.getElementById('btn-resume').addEventListener('click', () => pause(false));
  }
  return { clear, clearActions, install };
})();
