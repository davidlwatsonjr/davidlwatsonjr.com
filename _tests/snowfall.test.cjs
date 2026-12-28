const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const script = readFileSync(join(__dirname, '../assets/snowfall.js'), 'utf8');

function start(date, search = '', reducedMotion = false, hidden = false) {
  const calls = { canvas: 0, frames: 0, observers: 0 };
  runInNewContext(script, {
    Date: class extends Date {
      constructor() { super(...date); }
    },
    URLSearchParams,
    window: { location: { search } },
    document: {
      hidden,
      querySelector() {
        calls.canvas++;
        return { getContext: () => ({ clearRect() {} }) };
      },
      addEventListener() {},
    },
    matchMedia: () => ({ matches: reducedMotion, addEventListener() {} }),
    requestAnimationFrame: () => ++calls.frames,
    cancelAnimationFrame() {},
    ResizeObserver: class {
      observe() { calls.observers++; }
    },
  });
  return calls;
}

for (const [name, date, expected] of [
  ['November 30', [2026, 10, 30, 23, 59], 0],
  ['December 1', [2026, 11, 1], 1],
  ['December 31', [2026, 11, 31], 1],
  ['January 1', [2027, 0, 1], 1],
  ['January 6', [2027, 0, 6, 23, 59], 1],
  ['January 7', [2027, 0, 7], 0],
  ['July 4', [2027, 6, 4], 0],
  ['December 1 next year', [2027, 11, 1], 1],
]) {
  test(name, () => {
    assert.deepEqual(start(date), { canvas: expected, frames: expected, observers: expected });
  });
}

test('snow preview bypasses dates but not reduced motion or hidden tabs', () => {
  const date = [2027, 6, 4];
  assert.equal(start(date, '?effect=snow').frames, 1);
  assert.equal(start(date, '?foo=bar&effect=snow').frames, 1);
  assert.equal(start(date, '?effect=snow', true).frames, 0);
  assert.equal(start(date, '?effect=snow', false, true).frames, 0);
  assert.equal(start([2027, 0, 6], '', true).frames, 0);
});

test('unknown effects retain normal season behavior', () => {
  assert.equal(start([2027, 6, 4], '?effect=leaves').canvas, 0);
  assert.equal(start([2027, 0, 6], '?effect=leaves').frames, 1);
});
