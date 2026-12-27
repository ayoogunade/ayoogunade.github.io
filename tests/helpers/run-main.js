// Runs main.js in a sandbox with just enough of a browser around it to drive
// the clock, the contact form and the sort buttons from node:test, with no dependencies.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..', '..');
const source = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function fakeElement({ id = '', dataset = {}, textContent = '', children = [], query = {} } = {}) {
  const listeners = {};
  const classes = new Set();
  const attrs = {};
  return {
    id, dataset, textContent, children, listeners, attrs,
    disabled: false,
    resetCalls: 0,
    style: { setProperty() {}, transform: '' },
    classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    setAttribute(name, value) { attrs[name] = value; },
    getAttribute(name) { return attrs[name] ?? null; },
    getBoundingClientRect: () => ({ top: 0 }),
    matches: () => false,
    querySelector: sel => query[sel] ?? fakeElement(),
    querySelectorAll: () => [],
    appendChild() {},
    animate() {},
    scrollIntoView() {},
    play: () => Promise.resolve(),
    pause() {},
    reset() { this.resetCalls += 1; },
  };
}

/**
 * Loads main.js. Options:
 *   fetch(url, init)  stub for window.fetch
 *   now               epoch ms that `new Date()` returns
 *   search            location.search, e.g. '?sort=built'
 * Returns the fake elements plus recorded fetch calls, history updates and interval callbacks.
 */
function runMain({ fetch, now = Date.UTC(2026, 0, 15, 18, 0), search = '' } = {}) {
  const status = fakeElement();
  const button = fakeElement({ textContent: 'Send message' });
  const form = fakeElement({ id: 'contact-form', query: { '.form-status': status, button } });
  const clock = fakeElement({ id: 'clock', textContent: 'Central Standard Time' });
  const sortNote = fakeElement({ id: 'sort-note' });
  const sortButtons = ['strongest', 'learned', 'proud', 'built'].map(sort => fakeElement({ dataset: { sort } }));
  const byId = {
    'contact-form': form,
    clock,
    'sort-note': sortNote,
    projects: fakeElement({ id: 'projects' }),
    work: fakeElement({ id: 'work' }),
  };
  const hero = fakeElement({ query: { '.cell-photo': fakeElement(), '.cell-text': fakeElement() } });

  const fetchCalls = [];
  const replaced = [];
  const intervals = [];
  const href = `https://ayoogunade.github.io/${search}`;
  const RealDate = Date;
  class FixedDate extends RealDate {
    constructor(...args) { super(...(args.length ? args : [now])); }
  }

  const document = {
    querySelector: sel => (sel === '.hero' ? hero : null),
    querySelectorAll: sel => (sel === '.sort' ? sortButtons : []),
    getElementById: elId => byId[elId] ?? null,
  };
  const context = {
    document,
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: fn => fn(),
    addEventListener() {},
    IntersectionObserver: class { observe() {} unobserve() {} },
    setTimeout: fn => fn(),
    setInterval: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; },
    fetch: (url, init) => { fetchCalls.push({ url, init }); return fetch ? fetch(url, init) : Promise.reject(new Error('no fetch stub')); },
    FormData: class { constructor(f) { this.form = f; } },
    URL,
    URLSearchParams,
    Date: FixedDate,
    location: { href, search },
    history: { replaceState: (_s, _t, url) => replaced.push(String(url)) },
    scrollY: 0,
    innerHeight: 800,
  };
  vm.runInNewContext(source, context, { filename: 'main.js' });

  return {
    form, status, button, clock, sortNote, sortButtons, fetchCalls, replaced, intervals,
    setNow(ms) { now = ms; },
    async submit() {
      const event = { preventDefault() { event.prevented = true; }, prevented: false };
      await Promise.all(form.listeners.submit.map(fn => fn(event)));
      return event;
    },
  };
}

module.exports = { runMain, html };
