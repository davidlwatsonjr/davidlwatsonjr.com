const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const script = readFileSync(join(__dirname, '../assets/seasonal-effects.js'), 'utf8');

function start(date, search = '', { reduced = false, hidden = false, dark = false, theme, preference, defaultEffect } = {}) {
  const calls = { canvas: 0, observers: 0, disconnects: 0, draws: 0, strokes: 0 };
  const callbacks = new Map();
  const frames = new Map();
  const media = {};
  let frameId = 0;
  let time = 100;
  const document = {
    hidden,
    documentElement: { dataset: { theme, defaultEffect, effectPreference: preference } },
    querySelector() {
      calls.canvas++;
      return canvas;
    },
    addEventListener(name, fn) { callbacks.set(name, fn); },
    removeEventListener(name, fn) { if (callbacks.get(name) === fn) callbacks.delete(name); },
  };
  const gradient = { addColorStop() {} };
  let bounds = { width: 900, height: 600 };
  const context = new Proxy({}, {
    get(target, key) {
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => gradient;
      if (key === 'fill' || key === 'fillRect') return () => calls.draws++;
      if (key === "ellipse") return (x, y) => { calls.splashY = y; };
      if (key === 'stroke') return () => calls.strokes++;
      return target[key] ?? (() => {});
    },
  });
  const canvas = {
    dataset: {},
    getContext: () => context,
    getBoundingClientRect: () => bounds,
  };
  runInNewContext(script, {
    Date: class extends Date { constructor() { super(...date); } },
    URLSearchParams,
    window: { location: { search } },
    document,
    matchMedia(query) {
      const state = {
        matches: query.includes('reduced-motion') ? reduced : dark,
        addEventListener(name, fn) { state.change = fn; },
        removeEventListener(name, fn) { if (state.change === fn) delete state.change; },
      };
      media[query] = state;
      return state;
    },
    devicePixelRatio: 1,
    Path2D: class { moveTo() {} lineTo() {} quadraticCurveTo() {} closePath() {} },
    requestAnimationFrame(fn) { frames.set(++frameId, fn); return frameId; },
    cancelAnimationFrame(id) { frames.delete(id); },
    ResizeObserver: class {
      constructor(fn) { this.fn = fn; }
      observe() { calls.observers++; callbacks.set('resize', this.fn); this.fn(); }
      disconnect() { calls.disconnects++; callbacks.delete('resize'); }
    },
    MutationObserver: class {
      constructor(fn) { callbacks.set('theme', fn); }
      observe() {}
      disconnect() { callbacks.delete('theme'); }
    },
  });
  return {
    calls, canvas, frames, document, media, callbacks,
    resize(width, height) { bounds = { width, height }; callbacks.get('resize')(); },
    step(ms = 16) {
      time += ms;
      const current = [...frames.values()];
      frames.clear();
      for (const fn of current) fn(time);
    },
  };
}

for (const [month, day, expected] of [
  [1, 1, 'confetti'], [1, 2, 'snow'], [1, 6, 'snow'], [1, 7, undefined],
  [3, 19, undefined], [3, 20, 'petals'], [4, 15, 'petals'], [4, 16, undefined],
  [6, 20, undefined], [6, 21, 'fireflies'], [7, 3, 'fireflies'], [7, 4, 'fireworks'], [7, 5, 'fireflies'], [7, 31, 'fireflies'], [8, 1, undefined], [8, 27, undefined], [8, 28, 'birthday'], [8, 29, undefined],
  [9, 30, undefined], [10, 1, 'leaves'], [10, 30, 'leaves'], [10, 31, 'halloween'], [11, 1, 'leaves'], [11, 30, 'leaves'],
  [12, 1, 'snow'], [12, 30, 'snow'], [12, 31, 'confetti'],
]) {
  test(`local date ${month}/${day} selects ${expected ?? 'none'}`, () => {
    const r = start([2027, month - 1, day, 23, 59], '', { dark: true });
    assert.equal(r.canvas.dataset.effect, expected);
    assert.equal(r.frames.size, expected ? 1 : 0);
    assert.equal(r.calls.observers, expected ? 1 : 0);
  });
}

for (const effect of ['snow', 'confetti', 'petals', 'fireflies', 'leaves', 'fireworks', 'birthday', 'halloween', 'thanksgiving']) {
  test(`${effect} override draws outside season and supersedes New Year`, () => {
    const r = start([2027, 1, 1], '?effect=' + effect);
    assert.equal(r.canvas.dataset.effect, effect);
    r.step();
    assert.ok(r.calls.draws > 0);
    assert.equal(start([2027, 11, 31], '?effect=' + effect).canvas.dataset.effect, effect);
    assert.equal(start([2027, 1, 1], '?effect=' + effect, { reduced: true }).frames.size, 0);
    assert.equal(start([2027, 1, 1], '?effect=' + effect, { hidden: true }).frames.size, 0);
  });
}

test('none overrides the schedule; invalid values use normal date selection', () => {
  assert.equal(start([2027, 11, 25], '?effect=none').calls.canvas, 0);
  assert.equal(start([2027, 11, 25], '?effect=unknown').canvas.dataset.effect, 'snow');
  assert.equal(start([2027, 1, 1], '?effect=unknown').calls.canvas, 0);
});

test('confetti finishes and never restarts on visibility or motion changes', () => {
  const r = start([2027, 0, 1]);
  for (let i = 0; i < 320; i++) r.step(16);
  assert.equal(r.frames.size, 0);
  r.callbacks.get('visibilitychange')();
  r.media['(prefers-reduced-motion: reduce)'].change();
  assert.equal(r.frames.size, 0);
});

test('automatic fireflies respond to effective theme, preview works in light', () => {
  const r = start([2027, 6, 1]);
  assert.equal(r.frames.size, 0);
  r.document.documentElement.dataset.theme = 'dark';
  r.callbacks.get('theme')();
  assert.equal(r.frames.size, 1);
  r.document.documentElement.dataset.theme = 'light';
  r.callbacks.get('theme')();
  assert.equal(r.frames.size, 0);
  assert.equal(start([2027, 6, 1], '', { dark: true, theme: 'light' }).frames.size, 0);
  assert.equal(start([2027, 1, 1], '?effect=fireflies').frames.size, 1);
});

test('animation pauses in a hidden tab and resumes when visible', () => {
  const r = start([2027, 9, 1]);
  r.document.hidden = true;
  r.callbacks.get('visibilitychange')();
  assert.equal(r.frames.size, 0);
  r.document.hidden = false;
  r.callbacks.get('visibilitychange')();
  assert.equal(r.frames.size, 1);
  const motion = r.media['(prefers-reduced-motion: reduce)'];
  motion.matches = true;
  motion.change();
  assert.equal(r.frames.size, 0);
});

test('following year uses the same local schedule', () => {
  assert.equal(start([2028, 11, 1]).canvas.dataset.effect, 'snow');
});

test('saved choice overrides the season; recognized query overrides saved choice', () => {
  assert.equal(start([2027, 0, 1], '', { preference: 'leaves' }).canvas.dataset.effect, 'leaves');
  assert.equal(start([2027, 0, 1], '', { preference: 'none' }).calls.canvas, 0);
  assert.equal(start([2027, 0, 1], '?effect=petals', { preference: 'none' }).canvas.dataset.effect, 'petals');
  assert.equal(start([2027, 0, 1], '?effect=unknown', { preference: 'leaves' }).canvas.dataset.effect, 'leaves');
  assert.equal(start([2027, 0, 1], '', { preference: 'default' }).canvas.dataset.effect, 'confetti');
});

test('changing effect immediately replaces animation and disposes old observers', () => {
  const r = start([2027, 11, 1]);
  const change = preference => {
    r.document.documentElement.dataset.effectPreference = preference;
    r.callbacks.get('site-settings-change')();
  };
  change('none');
  assert.equal(r.frames.size, 0);
  assert.equal(r.canvas.dataset.effect, undefined);
  assert.equal(r.calls.disconnects, 1);
  change('petals');
  assert.equal(r.canvas.dataset.effect, 'petals');
  assert.equal(r.frames.size, 1);
  change('fireflies');
  assert.equal(r.canvas.dataset.effect, 'fireflies');
  assert.equal(r.frames.size, 1);
  assert.equal(r.calls.disconnects, 2);
  change('default');
  assert.equal(r.canvas.dataset.effect, 'snow');
  assert.equal(r.frames.size, 1);
  assert.equal(r.calls.disconnects, 3);
});

test('query preview remains active when saved preference changes without restarting', () => {
  const r = start([2027, 1, 1], '?effect=leaves');
  r.document.documentElement.dataset.effectPreference = 'none';
  r.callbacks.get('site-settings-change')();
  assert.equal(r.canvas.dataset.effect, 'leaves');
  assert.equal(r.calls.observers, 1);
  assert.equal(r.calls.disconnects, 0);
});

test('out-of-season settings can start an effect; reduced motion remains authoritative', () => {
  const r = start([2027, 1, 1], '', { reduced: true });
  r.document.documentElement.dataset.effectPreference = 'petals';
  r.callbacks.get('site-settings-change')();
  assert.equal(r.canvas.dataset.effect, 'petals');
  assert.equal(r.frames.size, 0);
});

test('July Fourth fireworks use the local date in both themes and every year', () => {
  for (const year of [2027, 2028]) {
    for (const theme of ['light', 'dark']) {
      const r = start([year, 6, 4], '', { theme });
      assert.equal(r.canvas.dataset.effect, 'fireworks');
      assert.equal(r.frames.size, 1);
    }
  }
  assert.equal(start([2027, 6, 4], '', { preference: 'none' }).calls.canvas, 0);
  assert.equal(start([2027, 6, 4], '?effect=fireflies').canvas.dataset.effect, 'fireflies');
  assert.equal(start([2027, 1, 1], '', { preference: 'fireworks' }).canvas.dataset.effect, 'fireworks');
});

test('fireworks launch, burst, then finish without restarting on motion or visibility changes', () => {
  const r = start([2027, 6, 4]);
  r.step();
  assert.ok(r.calls.draws > 0, 'rocket drawn');
  for (let i = 0; i < 50; i++) r.step();
  const strokes = r.calls.strokes;
  r.step();
  assert.ok(r.calls.strokes - strokes >= 42, 'radial spark trails drawn');
  r.resize(360, 640);
  assert.equal(r.canvas.width, 360);
  assert.equal(r.canvas.height, 640);
  assert.equal(r.frames.size, 1);
  for (let i = 0; i < 320; i++) r.step();
  assert.equal(r.frames.size, 0);
  r.callbacks.get('visibilitychange')();
  r.media['(prefers-reduced-motion: reduce)'].change();
  assert.equal(r.frames.size, 0);
});

test('fireworks pause and resume, and switching effects removes their observers', () => {
  const r = start([2027, 6, 4]);
  const motion = r.media['(prefers-reduced-motion: reduce)'];
  motion.matches = true;
  motion.change();
  assert.equal(r.frames.size, 0);
  motion.matches = false;
  motion.change();
  assert.equal(r.frames.size, 1);
  r.document.hidden = true;
  r.callbacks.get('visibilitychange')();
  assert.equal(r.frames.size, 0);
  r.document.hidden = false;
  r.callbacks.get('visibilitychange')();
  assert.equal(r.frames.size, 1);
  r.document.documentElement.dataset.effectPreference = 'none';
  r.callbacks.get('site-settings-change')();
  assert.equal(r.frames.size, 0);
  assert.equal(r.calls.disconnects, 1);
  assert.equal(r.canvas.dataset.effect, undefined);
  assert.equal(r.callbacks.has('visibilitychange'), false);
  assert.equal(motion.change, undefined);
});

test('Thanksgiving is the fourth local Thursday of November, not a fixed day or the last Thursday', () => {
  for (const [year, day] of [[2023, 23], [2024, 28], [2025, 27], [2026, 26], [2027, 25], [2028, 23], [2029, 22]]) {
    assert.equal(start([year, 10, day - 1]).canvas.dataset.effect, 'leaves');
    assert.equal(start([year, 10, day, 23, 59]).canvas.dataset.effect, 'thanksgiving');
    assert.equal(start([year, 10, day + 1]).canvas.dataset.effect, 'leaves');
  }
  assert.equal(start([2029, 10, 29]).canvas.dataset.effect, 'leaves');
});

for (const [month, day, effect] of [[7, 28, 'birthday'], [9, 31, 'halloween'], [10, 25, 'thanksgiving']]) {
  test(`${effect} respects settings precedence, both themes and motion preferences`, () => {
    for (const theme of ['light', 'dark']) {
      const r = start([2027, month, day], '', { theme });
      assert.equal(r.canvas.dataset.effect, effect);
      r.step();
      assert.ok(r.calls.draws > 0);
      assert.equal(start([2027, month, day], '', { theme, reduced: true }).frames.size, 0);
    }
    assert.equal(start([2027, month, day], '', { preference: 'none' }).calls.canvas, 0);
    assert.equal(start([2027, month, day], '?effect=snow', { preference: effect }).canvas.dataset.effect, 'snow');
    assert.equal(start([2028, 1, 2], '', { preference: effect }).canvas.dataset.effect, effect);
  });
  test(`${effect} pauses, resizes and disposes when switched`, () => {
    const r = start([2027, month, day]);
    r.step();
    r.resize(360, 640);
    assert.equal(r.canvas.width, 360);
    assert.equal(r.canvas.height, 640);
    r.document.hidden = true;
    r.callbacks.get('visibilitychange')();
    assert.equal(r.frames.size, 0);
    r.document.hidden = false;
    r.callbacks.get('visibilitychange')();
    assert.equal(r.frames.size, 1);
    const motion = r.media['(prefers-reduced-motion: reduce)'];
    motion.matches = true;
    motion.change();
    assert.equal(r.frames.size, 0);
    motion.matches = false;
    motion.change();
    assert.equal(r.frames.size, 1);
    r.document.documentElement.dataset.effectPreference = 'none';
    r.callbacks.get('site-settings-change')();
    assert.equal(r.frames.size, 0);
    assert.equal(r.calls.disconnects, 1);
    assert.equal(r.canvas.dataset.effect, undefined);
    assert.equal(r.callbacks.has('visibilitychange'), false);
    assert.equal(motion.change, undefined);
  });
}

test('birthday celebration finishes after five seconds and does not restart on visibility changes', () => {
  const r = start([2027, 7, 28]);
  for (let i = 0; i < 300; i++) r.step();
  assert.equal(r.frames.size, 1);
  for (let i = 0; i < 30; i++) r.step();
  assert.equal(r.frames.size, 0);
  r.callbacks.get('visibilitychange')();
  r.media['(prefers-reduced-motion: reduce)'].change();
  assert.equal(r.frames.size, 0);
});

test('404 default beats the calendar but yields to saved choices and previews', () => {
  for (const date of [[2027, 0, 1], [2027, 1, 1], [2027, 6, 4], [2027, 10, 25]]) {
    const page = (preference, search = '') =>
      start(date, search, { defaultEffect: 'rain', preference }).canvas.dataset.effect;
    assert.equal(page(), 'rain');
    assert.equal(page('default', '?effect=invalid'), 'rain');
    assert.equal(page('none'), undefined);
    assert.equal(page('snow'), 'snow');
    assert.equal(page('rain', '?effect=none'), undefined);
    assert.equal(page('none', '?effect=rain'), 'rain');
    assert.equal(page('none', '?effect=petals'), 'petals');
  }
});

test('rain draws streaks and ground splashes, pauses, resizes and cleans up', () => {
  const date = [2027, 6, 4];
  const r = start(date, '?effect=rain', { reduced: true });
  assert.equal(r.frames.size, 0);
  const motion = r.media['(prefers-reduced-motion: reduce)'];
  motion.matches = false;
  motion.change();
  r.resize(390, 844);
  for (let i = 0; i < 140; i++) r.step(50);
  assert.ok(r.calls.strokes > 0);
  assert.ok(r.calls.splashY >= 824 && r.calls.splashY < 844);
  assert.equal(r.frames.size, 1);
  r.document.hidden = true;
  r.callbacks.get('visibilitychange')();
  assert.equal(r.frames.size, 0);
  r.document.hidden = false;
  r.callbacks.get('visibilitychange')();
  assert.equal(r.frames.size, 1);

  const page = start(date, '', { preference: 'rain' });
  assert.equal(page.canvas.dataset.effect, 'rain');
  page.document.documentElement.dataset.effectPreference = 'none';
  page.callbacks.get('site-settings-change')();
  assert.equal(page.frames.size, 0);
  assert.equal(page.calls.disconnects, 1);
  assert.equal(page.callbacks.has('visibilitychange'), false);
  assert.equal(page.media['(prefers-reduced-motion: reduce)'].change, undefined);
});

test('returning to Default on a 404 restores rain once, even on July 4', () => {
  const r = start([2027, 6, 4], '', { defaultEffect: 'rain', preference: 'none' });
  const change = preference => {
    r.document.documentElement.dataset.effectPreference = preference;
    r.callbacks.get('site-settings-change')();
  };
  change('fireflies');
  assert.equal(r.frames.size, 1, 'explicit fireflies work in light mode');
  change('default');
  change('default');
  assert.equal(r.canvas.dataset.effect, 'rain');
  assert.equal(r.frames.size, 1);
  assert.equal(r.calls.observers, 2);
  assert.equal(r.calls.disconnects, 1);
});
