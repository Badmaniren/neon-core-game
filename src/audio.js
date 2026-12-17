// Short, local Web Audio cues. No decoding, background loops or gameplay RNG.
// UI preferences are optional: embedded WebViews can disallow storage.
const feedback = (() => {
  const motion = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const defaults = { sound: true, shake: motion, haptics: motion && !!navigator.vibrate };
  const values = { ...defaults };
  const key = 'ashen.feedback.v1';
  try {
    const saved = JSON.parse(window.localStorage.getItem(key));
    for (const name of Object.keys(defaults)) {
      if (typeof saved?.[name] === 'boolean') values[name] = saved[name];
    }
  } catch { /* Defaults are sufficient for private browsing. */ }
  function pulse(ms) {
    if (!values.haptics || document.hidden) return;
    try { navigator.vibrate?.(ms); } catch { /* No vibration service. */ }
  }
  function install() {
    for (const name of Object.keys(defaults)) {
      const button = document.getElementById('toggle-' + name);
      if (name === 'haptics' && !navigator.vibrate) {
        button.hidden = true;
        continue;
      }
      const refresh = () => button.setAttribute('aria-pressed', String(values[name]));
      refresh();
      button.addEventListener('click', () => {
        values[name] = !values[name];
        refresh();
        try { window.localStorage.setItem(key, JSON.stringify(values)); } catch { /* Session only. */ }
        if (name === 'sound') {
          sfx.unlock();
          sfx.volume();
          if (values.sound) sfx.pickup();
        }
        if (name === 'haptics') pulse(24);
      });
    }
    const gesture = () => sfx.unlock();
    window.addEventListener('pointerdown', gesture, true);
    window.addEventListener('keydown', gesture, true);
    document.addEventListener('visibilitychange', () => sfx.volume());
  }
  return {values, pulse, install};
})();

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.unavailable = false;
    this.last = new Map();
    this.serial = 0;
  }
  unlock() {
    if (!feedback.values.sound || document.hidden || this.unavailable) return;
    try {
      if (!this.ctx) {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) { this.unavailable = true; return; }
        this.connect(new Context({latencyHint: 'interactive'}));
      }
      if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
        this.ctx.resume().catch(() => {}); // Try again on the next gesture.
      }
    } catch {
      this.unavailable = true;
    }
  }
  connect(ctx) {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.knee.value = 8;
    limit.ratio.value = 8;
    limit.attack.value = .003;
    limit.release.value = .16;
    this.bus.connect(limit).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    let seed = 1753;
    for (let i=0; i < data.length; i++) {
      seed = seed * 16807 % 2147483647;
      data[i] = seed / 1073741824 - 1;
    }
    this.volume();
  }
  volume() {
    if (!this.ctx || !this.bus) return;
    this.bus.gain.setTargetAtTime(feedback.values.sound && !document.hidden ? .71 : 0, this.ctx.currentTime, .009);
  }
  play(id, gap, fn) {
    if (!feedback.values.sound || this.unavailable || document.hidden || this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - (this.last.get(id) ?? -1) < gap) return;
    this.last.set(id, now);
    this.serial++;
    fn(now);
  }
  // The attack stays short enough for a parry or boot contact to read.
  voice(start, duration, volume, attack = .003) {
    const gain = this.ctx.createGain();
    gain.connect(this.bus);
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    return gain;
  }
  tone(t, from, to, duration, volume, type = 'sine', attack) {
    const node = this.ctx.createOscillator();
    node.type = type;
    node.frequency.setValueAtTime(from, t);
    node.frequency.exponentialRampToValueAtTime(to, t + duration);
    node.connect(this.voice(t, duration, volume, attack));
    node.start(t);
    node.stop(t + duration);
  }
  air(t, from, to, duration, volume, attack = .004) {
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noise;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(from, t);
    band.frequency.exponentialRampToValueAtTime(to, t + duration);
    band.Q.value = .8;
    noise.connect(band).connect(this.voice(t, duration, volume, attack));
    noise.start(t, (this.serial * .137) % .8);
    noise.stop(t + duration);
  }
  ring(t, pitch, volume, length) {
    this.tone(t, pitch, pitch * .997, length, volume);
    this.tone(t, pitch * 1.49, pitch * 1.5, length * .65, volume * .46);
    this.tone(t, pitch * 2.17, pitch * 2.15, length * .42, volume * .36);
  }
  slash(step = 1, pitch = 1, contact) {
    this.play('slash', .05, t => {
      const force = step === 3 ? 1.24 : 1;
      const delay = contact ?? Math.min(.18, (step === 3 ? .122 : .082) / pitch);
      this.air(t, (step === 2 ? 800 : 2300) * pitch, (step === 2 ? 3400 : 235) * pitch,
        delay + .21, .39 * force, delay);
      this.tone(t, 180 * pitch, 57, delay + .17, .09 * force, 'triangle', delay * .75);
    });
  }
  impact(heavy = false, kind) {
    this.play('impact', .036, t => {
      if (kind==='daggers') {
        this.air(t,5000,850,.114,.32);
        this.ring(t+.006,1120,.083,.125);
        this.tone(t,244,96,.11,.21);
        return;
      }
      if (kind==='hammer') {
        this.tone(t,103,34,.33,.28);
        this.air(t+.02,860,70,.27,.31);
      }
      this.air(t, 3300, 110, .18, .47);
      this.tone(t, heavy ? 155 : 210, 39, heavy ? .42 : .25, heavy ? .46 : .32);
      this.ring(t + .008, heavy ? 376 : 613, .095, .29);
    });
  }
  boneSnap() {
    this.play('crack', .065, t => {
      this.air(t, 2100, 340, .09, .47);
      this.air(t+.035, 1350, 240, .16, .31);
    });
  }
  woodBreak() {
    this.play('wood', .06, t => {
      this.air(t, 2400, 310, .36, .52);
      for (let i=0; i<4; i++) this.tone(t+i*.032, 317-i*41, 84, .16, .15, 'triangle');
    });
  }
  chainClink() { this.play('chain', .082, t => this.ring(t, 1400 + this.serial % 5 * 43, .064, .31)); }
  thunder() {
    this.play('thunder', .15, t => {
      this.air(t, 3400, 80, .63, .58);
      this.air(t+.076, 435, 64, .91, .55);
      this.tone(t, 128, 34, .84, .39, 'triangle');
    });
  }
  parryClang() {
    this.play('parry', .085, t => {
      this.air(t, 4550, 690, .21, .31);
      this.ring(t, 932, .21, .89);
      this.ring(t+.08, 1397, .086, .66);
    });
  }
  jump() {
    this.play('jump', .06, t => {
      this.air(t, 610, 2900, .33, .31, .045);
      this.tone(t, 119, 209, .21, .092, 'triangle');
    });
  }
  step() {
    this.play('step', .063, t => {
      this.air(t, this.serial % 2 ? 1200 : 980, 330, .12, .17);
      this.tone(t, 112, 49, .116, .12);
      this.tone(t+.016, 572, 471, .06, .021);
    });
  }
  dash() {
    this.play('dash', .1, t => {
      this.air(t, 1600, 110, .43, .39, .058);
      this.air(t+.099, 2220, 280, .26, .21, .033);
      this.tone(t, 161, 65, .29, .12, 'triangle');
    });
  }
  brake() {
    this.play('brake', .11, t => {
      this.air(t, 1770, 330, .205, .22, .013);
      this.air(t+.055, 2100, 640, .118, .10);
      this.tone(t, 134, 58, .13, .145, 'triangle');
    });
  }
  ward() {
    this.play('ward', .16, t => {
      this.ring(t,587,.052,.64);
      this.tone(t,176,352,.28,.09,'sine',.085);
    });
  }
  bell(echo) {
    this.play('bell', .12, t => {
      this.ring(t,echo?392:196,echo?.115:.135,echo?1.1:.76);
      this.tone(t,echo?395:198,echo?392:196,.94,.063);
    });
  }
  chill() {
    this.play('chill',.12, t => {
      for (let i=0;i<3;i++) this.ring(t+i*.033,1175+i*366,.042,.35);
    });
  }
  steam() {
    this.play('steam',.14,t => {
      this.air(t,880,4400,.48,.35,.027);
      this.tone(t,181,65,.24,.14);
    });
  }
  ignite() {
    this.play('ignite',.11,t => {
      this.air(t,460,1900,.26,.29,.032);
      this.air(t+.05,1530,270,.32,.24);
    });
  }
  wisp() {
    this.play('wisp',.09,t => {
      this.tone(t,1174,587,.34,.08);
      this.ring(t+.07,880,.053,.37);
    });
  }
  star() {
    this.play('star',.18,t => {
      this.air(t,1150,180,.57,.45);
      for (const pitch of [294,440,587]) this.ring(t+.02,pitch,.062,.83);
    });
  }
  warning(boss) {
    this.play('warning', .13, t => {
      this.ring(t, boss ? 293 : 587, .073, .54);
      this.air(t, 650, 1980, boss ? .57 : .39, .1, .17);
    });
  }
  pickup() { this.play('pickup', .08, t => this.ring(t, 1174, .092, .53)); }
  chime(notes) {
    this.play('chime', .18, t => {
      notes.forEach((note, i) => this.ring(t + .098*i, note, .092, 1.18));
    });
  }
}
window.sfx = new AudioEngine();
feedback.install();
