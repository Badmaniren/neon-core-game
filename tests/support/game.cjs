// Run the same classic scripts as index.html. Replace canvas, audio and
// browser event sources only. Browser smoke tests exercise the real DOM.
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const sources = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...sources.matchAll(/<script src="(src\/[^"]+)"/g)]
  .map(m => m[1])
  .filter(name => !['src/assets.js', 'src/sprites.js', 'src/renderer.js', 'src/scenery.js'].includes(name))
  .map(filename => new vm.Script(fs.readFileSync(path.join(root, filename), 'utf8'), { filename }));

function target() {
  const events = {};
  return {
    addEventListener(type, callback) { (events[type] ||= []).push(callback); },
    fire(type, props = {}) {
      for (const cb of events[type] || []) cb({ preventDefault() {}, ...props });
    }
  };
}

function element() {
  const classes = new Set();
  return {
    ...target(), style: {}, dataset: {},
    classList: {
      add: c => classes.add(c), remove: c => classes.delete(c),
      toggle: (c, on) => on ? classes.add(c) : classes.delete(c),
      contains: c => classes.has(c)
    },
    children: [],
    set innerHTML(value) {
      this.markup = value;
      if (value === '') {
        for (const c of this.children) c.parentNode = null;
        this.children.length = 0;
      }
    },
    get innerHTML() { return this.markup || ''; },
    appendChild(child) { child.parentNode = this; this.children.push(child); },
    click() { this.onclick?.(); },
    getContext: () => ({}),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 150, height: 150 }),
    setPointerCapture() {}, setAttribute() {}, focus() {}
  };
}

function game(random = 0, {storage = require('./storage.cjs')(), start = true} = {}) {
  const elements = {};
  const ctx = vm.createContext({
    document: {
      ...target(),
      createElement: element,
      getElementById: id => elements[id] ||= element(),
    },
    ...target(), Assets: { ready: true }, navigator: {}, performance: { now: () => 0 },
    innerWidth: 800, innerHeight: 390, localStorage: storage,
    requestAnimationFrame() {}, random
  });
  ctx.window = ctx;
  vm.runInContext('Math.random = () => random', ctx);
  for (const script of scripts) script.runInContext(ctx);
  vm.runInContext(`
    sfx = new Proxy({}, { get: () => () => {} });
    window.render = () => {};
    window.drawRitual = () => {};
    Object.assign(window, { player, input, cam, Physics, Relics, RelicCombat, attempts, progress, ritual });
    window.awaitReturn = () => {
      for (let i=0; i<6 && ritual.hidden; i++) advanceFrame(prev+100);
      if (ritual.hidden || attempts.current) throw Error('Return screen was not reached');
    };
    window.restore = () => { awaitReturn(); summon.click(); };
  `, ctx);
  if (start) elements['btn-summon'].click();
  ctx.WORLD.enemies = [];
  return ctx;
}

module.exports = game;
