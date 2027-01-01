const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const settings = readFileSync(join(__dirname, '../assets/settings.js'), 'utf8');
const modalHistory = readFileSync(join(__dirname, '../assets/modal-history.js'), 'utf8');
const screensaver = readFileSync(join(__dirname, '../assets/idle-screensaver.js'), 'utf8');
const themeKey = 'dwatson-site-theme';
const effectKey = 'dwatson-site-effect';
const timeoutKey = 'dwatson-site-screensaver-timeout';
const legacyKey = 'dwatson-site-screensaver';

function target(properties = {}) {
  const events = new Map();
  return {
    ...properties, events,
    addEventListener(name, fn) {
      if (!events.has(name)) events.set(name, []);
      events.get(name).push(fn);
    },
    emit(name, props = {}) {
      for (const fn of events.get(name) ?? []) fn({ type: name, ...props });
    },
    dispatchEvent(event) { this.emit(event.type); },
  };
}

function setup(values = {}, { search = '', unavailable = false, noExtras = false } = {}) {
  const storage = new Map(Object.entries(values));
  const theme = target({ value: '' });
  const effect = target({ value: '' });
  const timeout = target({
    value: '', invalidReports: 0,
    reportValidity() { this.invalidReports++; },
  });
  Object.defineProperty(timeout, 'valueAsNumber', { get() { return this.value === '' ? NaN : Number(this.value); } });
  const fields = { theme, effect: noExtras ? null : effect, screensaverTimeout: noExtras ? null : timeout };
  const form = target({ elements: { namedItem: key => fields[key] } });
  const closeButton = target();
  const dialog = target({
    open: false,
    querySelector: selector => selector === '.settings-close' ? closeButton : form,
    showModal() { this.open = true; },
    close() { this.open = false; this.emit('close'); },
    getBoundingClientRect() { return { left: 100, top: 100, right: 300, bottom: 300 }; },
  });
  const button = target({ hidden: true });
  const help = { hidden: true };
  const root = { dataset: {}, style: {} };
  const meta = { dataset: { light: '#fff', dark: '#000' } };
  const doc = target({
    documentElement: root, body: { style: {} }, getElementById: () => noExtras ? null : help,
    querySelector(selector) { return { '.settings-button': button, '#site-settings': dialog, 'meta[name="theme-color"]': meta }[selector]; },
  });
  const window = target({ matchMedia: () => target({ matches: false }), location: { search }, scrollX: 0, scrollY: 0, scrollTo() {} });
  const historyEntries = [{ state: null, url: 'https://site.test/previous' }, { state: { site: true }, url: 'https://site.test/current' + search }];
  let historyIndex = 1;
  Object.defineProperty(window.location, 'href', { get: () => historyEntries[historyIndex].url });
  window.history = {
    get state() { return historyEntries[historyIndex].state; },
    pushState(state) { historyEntries.splice(++historyIndex, Infinity, { state, url: historyEntries[historyIndex - 1].url }); },
    replaceState(state) { historyEntries[historyIndex].state = state; },
    back() {
      if (historyIndex === 0) return;
      historyIndex--;
      window.emit('popstate', { state: this.state, stopImmediatePropagation() {} });
    },
  };
  runInNewContext(modalHistory, { window });
  runInNewContext(settings, {
    document: doc, window, URLSearchParams, Event,
    localStorage: {
      getItem(key) { if (unavailable) throw Error(); return storage.get(key) ?? null; },
      setItem(key, value) { if (unavailable) throw Error(); storage.set(key, value); },
    },
  });
  doc.emit('DOMContentLoaded');
  return { root, theme, effect, timeout, storage, doc, window, help, dialog, closeButton, button, form, meta };
}
test('defaults to system theme, seasonal effects, and three minutes', () => {
  const r = setup();
  assert.equal(r.theme.value, 'system');
  assert.equal(r.effect.value, 'default');
  assert.equal(r.timeout.value, '3');
  assert.equal(r.root.dataset.screensaverTimeout, '3');
  assert.equal(r.button.hidden, false);
});
test('legacy screensaver on/off migrate to 3/0 without changing theme', () => {
  for (const [value, expected] of [['on', '3'], ['off', '0']]) {
    const r = setup({ [legacyKey]: value, [themeKey]: 'dark' });
    assert.equal(r.timeout.value, expected);
    assert.equal(r.storage.get(timeoutKey), expected);
    assert.equal(r.theme.value, 'dark');
    assert.equal(r.root.dataset.theme, 'dark');
  }
  assert.equal(setup({ [legacyKey]: 'off', [timeoutKey]: '12' }).timeout.value, '12');
});
test('invalid saved values use safe defaults', () => {
  for (const value of ['-1','1441','1.5','','NaN','Infinity','3e2']) {
    const r = setup({ [timeoutKey]: value, [themeKey]: 'invalid', [effectKey]: 'invalid' });
    assert.equal(r.timeout.value, '3');
    assert.equal(r.theme.value, 'system');
    assert.equal(r.effect.value, 'default');
  }
});
test('valid changes apply immediately and persist; invalid values are not saved', () => {
  const r = setup();
  r.theme.value = 'dark'; r.theme.emit('change');
  assert.equal(r.root.dataset.theme, 'dark');
  assert.equal(r.storage.get(themeKey), 'dark');
  r.effect.value = 'leaves'; r.effect.emit('change');
  assert.equal(r.root.dataset.effectPreference, 'leaves');
  assert.equal(r.storage.get(effectKey), 'leaves');
  for (const value of ['0','1','1440']) {
    r.timeout.value = value; r.timeout.emit('change');
    assert.equal(r.storage.get(timeoutKey), value);
    assert.equal(r.root.dataset.screensaverTimeout, value);
  }
  for (const value of ['','-1','1.5','1441']) {
    r.timeout.value = value; r.timeout.emit('change');
    assert.equal(r.storage.get(timeoutKey), '1440');
    assert.equal(r.root.dataset.screensaverTimeout, '1440');
  }
  assert.equal(r.timeout.invalidReports, 4);
});
test('storage events sync controls and URL preview is identified without overwriting choice', () => {
  const r = setup({ [effectKey]: 'none' }, { search: '?effect=snow' });
  assert.equal(r.help.hidden, false);
  assert.equal(r.effect.value, 'none');
  r.storage.set(effectKey, 'petals');
  r.window.emit('storage', { key: effectKey });
  assert.equal(r.root.dataset.effectPreference, 'petals');
  assert.equal(r.effect.value, 'petals');
  assert.equal(r.storage.get(effectKey), 'petals');
  assert.equal(setup({}, { search: '?effect=invalid' }).help.hidden, true);
});
test('storage failure preserves same-page effects and optional settings do not break other pages', () => {
  const r = setup({}, { unavailable: true });
  r.effect.value = 'fireflies'; r.effect.emit('change');
  assert.equal(r.root.dataset.effectPreference, 'fireflies');
  const other = setup({}, { noExtras: true });
  other.theme.value = 'dark'; other.theme.emit('change');
  assert.equal(other.root.dataset.theme, 'dark');
});
test('dialog reopens with last valid timeout after invalid edit', () => {
  const r = setup();
  r.button.emit('click');
  r.timeout.value = '1441'; r.timeout.emit('change');
  r.dialog.open = false; r.dialog.emit('close');
  r.button.emit('click');
  assert.equal(r.timeout.value, '3');
});
function idleSetup(timeout = '3', reduced = false) {
  const timers = new Map();
  const frames = new Map();
  let now = 1000, id = 0;
  const img = { offsetWidth: 200, offsetHeight: 200, style: {} };
  const dialog = target({
    open: false, clientWidth: 1000, clientHeight: 800, querySelector: () => img,
    showModal() { this.open = true; }, close() { this.open = false; },
  });
  const doc = target({ documentElement: { dataset: { screensaverTimeout: timeout } }, querySelector: () => dialog });
  const window = target();
  runInNewContext(screensaver, {
    document: doc, window, matchMedia: () => target({ matches: reduced }),
    Date: { now: () => now }, performance: { now: () => now },
    setTimeout(fn, delay) { timers.set(++id, { fn, at: now + delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    requestAnimationFrame(fn) { frames.set(++id, fn); return id; },
    cancelAnimationFrame(id) { frames.delete(id); },
  });
  return {
    doc, dialog, timers, frames, img, window,
    change(value) { doc.documentElement.dataset.screensaverTimeout = String(value); doc.emit('site-settings-change'); },
    tick(ms) { now += ms; for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.fn(); } },
  };
}
test('timeout zero disables; integer minutes reschedule immediately', () => {
  const r = idleSetup('0');
  assert.equal(r.timers.size, 0);
  r.change(1); r.tick(59999);
  assert.equal(r.dialog.open, false);
  r.tick(1); assert.equal(r.dialog.open, true);
  r.change(0); assert.equal(r.dialog.open, false);
  assert.equal(r.timers.size, 0);
  assert.equal(r.frames.size, 0);
});
test('1440-minute timeout fits timer range; changing unrelated settings does not reset it', () => {
  const r = idleSetup('1440');
  assert.equal([...r.timers.values()][0].at, 1000 + 1440 * 60000);
  r.tick(60000);
  r.doc.emit('site-settings-change');
  assert.equal([...r.timers.values()][0].at, 1000 + 1440 * 60000);
});
test('screensaver respects reduced motion and trusted activity dismisses it', () => {
  const r = idleSetup('1', true);
  r.tick(60000);
  assert.equal(r.dialog.open, true);
  assert.equal(r.frames.size, 0);
  assert.equal(r.img.style.transform, 'translate(400px, 300px)');
  r.window.emit('keydown', { isTrusted: true, preventDefault() {}, stopImmediatePropagation() {} });
  assert.equal(r.dialog.open, false);
  assert.equal(r.timers.size, 1);
});

test('close icon and backdrop dismiss settings without discarding valid preferences', () => {
  const r = setup();
  r.button.emit('click');
  r.theme.value = 'dark'; r.theme.emit('change');
  r.timeout.value = '1441'; r.timeout.emit('change');
  r.closeButton.emit('click');
  assert.equal(r.dialog.open, false);
  assert.equal(r.timeout.value, '3');
  assert.equal(r.storage.get(themeKey), 'dark');
  assert.equal(r.root.style.overflow, undefined);
  r.button.emit('click');
  function gesture(start, end, target = r.dialog) {
    r.dialog.emit('pointerdown', { target: r.dialog, clientX: start, clientY: 150, button: 0 });
    r.dialog.emit('click', { target, clientX: end, clientY: 150, detail: 1 });
  }
  gesture(150, 50); // Drag from inside must not dismiss.
  assert.equal(r.dialog.open, true);
  gesture(150, 150); // Dialog padding must not dismiss.
  assert.equal(r.dialog.open, true);
  gesture(50, 50, r.form); // A dialog descendant must not dismiss.
  assert.equal(r.dialog.open, true);
  gesture(50, 50);
  assert.equal(r.dialog.open, false);
});

test('Back dismisses settings without changing the URL, then navigates normally', () => {
  const r = setup({}, { search: '?effect=snow' });
  const url = r.window.location.href;
  r.button.emit('click');
  assert.equal(r.window.location.href, url);
  r.theme.value = 'dark'; r.theme.emit('change');
  r.window.history.back();
  assert.equal(r.dialog.open, false);
  assert.equal(r.window.location.href, url);
  assert.equal(r.storage.get(themeKey), 'dark');
  assert.equal(r.root.style.overflow, undefined);
  r.button.emit('click'); r.closeButton.emit('click');
  assert.equal(r.window.location.href, url);
  r.window.history.back();
  assert.equal(r.window.location.href, 'https://site.test/previous');
});

test('fireworks can be selected, saved, restored, synced and previewed', () => {
  const r = setup();
  r.effect.value = 'fireworks';
  r.effect.emit('change');
  assert.equal(r.root.dataset.effectPreference, 'fireworks');
  assert.equal(r.storage.get(effectKey), 'fireworks');
  assert.equal(setup({ [effectKey]: 'fireworks' }).effect.value, 'fireworks');
  r.storage.set(effectKey, 'default');
  r.window.emit('storage', { key: effectKey });
  assert.equal(r.effect.value, 'default');
  r.storage.set(effectKey, 'fireworks');
  r.window.emit('storage', { key: effectKey });
  assert.equal(r.effect.value, 'fireworks');
  const preview = setup({ [effectKey]: 'none' }, { search: '?effect=fireworks' });
  assert.equal(preview.help.hidden, false);
  assert.equal(preview.effect.value, 'none');
});

test('seasonal effect options are chronological with Default first and None last', () => {
  const layout = readFileSync(join(__dirname, '../_layouts/default.html'), 'utf8');
  const select = layout.match(/<select id="site-effect"[^>]*>([\s\S]*?)<\/select>/)[1];
  const values = [...select.matchAll(/<option value="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(values, ['default', 'confetti', 'petals', 'fireflies', 'fireworks', 'birthday', 'leaves', 'halloween', 'thanksgiving', 'snow', 'rain', 'none']);
});

for (const effect of ['birthday', 'halloween', 'thanksgiving', 'rain']) {
  test(`${effect} can be selected, persisted, restored, synced and previewed`, () => {
    const r = setup();
    r.effect.value = effect;
    r.effect.emit('change');
    assert.equal(r.root.dataset.effectPreference, effect);
    assert.equal(r.storage.get(effectKey), effect);
    assert.equal(setup({ [effectKey]: effect }).effect.value, effect);
    r.storage.set(effectKey, 'none');
    r.window.emit('storage', { key: effectKey });
    assert.equal(r.effect.value, 'none');
    r.storage.set(effectKey, effect);
    r.window.emit('storage', { key: effectKey });
    assert.equal(r.effect.value, effect);
    const override = setup({ [effectKey]: 'none' }, { search: '?effect=' + effect });
    assert.equal(override.help.hidden, false);
    assert.equal(override.effect.value, 'none');
  });
}
