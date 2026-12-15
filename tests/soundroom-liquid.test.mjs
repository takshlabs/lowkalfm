import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { visualFrame } from '../public/soundroom/visual-state.js';
import { readSpectrum } from '../public/soundroom/visual-state.js';
import { runInNewContext } from 'node:vm';

const measured = { available: true, bass: 0.7, mid: 0.3, treble: 0.2, level: 0.4 };

import * as patternState from '../public/soundroom/pattern-state.js';
import { patterns, patternShader } from '../public/soundroom/patterns.js';
import { readWaterfallBins } from '../public/soundroom/waterfall-state.js';

function room({ graphics = true, reduced = false, storage = new Map() } = {}) {
  const nodes = new Map();
  const data = { draws: 0, bands: [] };
  const gl = new Proxy({
    texSubImage2D(...args) { data.bands = [...args.at(-1)]; },
    drawArrays() { data.draws++; },
  }, { get: (obj, field) => obj[field] ?? (() => true) });
  function element(id) {
    if (!nodes.has(id)) nodes.set(id, {
      dataset: {}, value: '65', events: {}, options: [],
      getContext: () => graphics ? gl : null,
      setAttribute(name, value) { this[name] = value; },
      addEventListener(type, listener) { this.events[type] = listener; },
      add(option) { this.options.push(option); },
      showModal() { this.open = true; }, close() { this.open = false; },
    });
    return nodes.get(id);
  }
  const window = Object.assign(element('window'), {
    location: { origin: 'https://example.com' }, parent: {},
    matchMedia: () => Object.assign(element('media'), { matches: reduced }),
    localStorage: {
      setItem: (key, value) => storage.set(key, value),
      getItem: (key) => storage.get(key),
      removeItem: (key) => storage.delete(key),
    },
  });
  const document = Object.assign(element('document'), {
    hidden: false, body: element('body'), documentElement: { style: { setProperty() {} } }, getElementById: element,
  });
  let now = 0;
  let tick;
  runInNewContext(script, {
    ...patternState, patterns, patternShader, readWaterfallBins, readSpectrum, visualFrame, window, document,
    Option: class { constructor(name, id) { this.value = id; } },
    performance: { now: () => now }, innerWidth: 900, innerHeight: 600,
    cancelAnimationFrame() { tick = null; }, requestAnimationFrame(fn) { tick = fn; return 1; }, console,
  });
  const send = (message) => window.events.message({ origin: window.location.origin, source: window.parent, data: message });
  return {
    window, element, data, document, canvas: element('shader-canvas-ANIMATION_5'),
    advance(ms) { now += ms; tick?.(now); },
    click(id) { element(id).events.click(); },
    play(isPlaying, sourceKey = 'a', currentTime = 0) { send({ channel: 'lowkal.audio.v1', type: 'state', state: { isPlaying, sourceKey, currentTime } }); },
    spectrum(value) { send({ channel: 'lowkal.analysis.v1', type: 'spectrum', data: value }); },
  };
}
const script = (await readFile(new URL('../public/soundroom/room-visuals.js', import.meta.url), 'utf8')).replace(/^import .*;\n/gm, '');

test('visuals accept real levels even when graphics are unavailable', () => {
  const r = room({ graphics: false });
  r.play(true);
  r.spectrum(measured);
  r.play(false);
  assert.equal(r.element('visual-status').textContent, 'Static light field');
  assert.equal(r.element('patterns-open').hidden, true);
});

test('Auto advances only during visible playback and blends two patterns briefly', () => {
  const r = room();
  const start = r.canvas.dataset.pattern;
  r.advance(80000);
  assert.equal(r.canvas.dataset.pattern, start);
  r.play(true);
  r.advance(74000);
  r.document.hidden = true;
  r.document.events.visibilitychange();
  r.advance(90000);
  r.document.hidden = false;
  r.document.events.visibilitychange();
  assert.equal(r.canvas.dataset.pattern, start);
  const before = r.data.draws;
  r.advance(1100);
  assert.notEqual(r.canvas.dataset.pattern, start);
  assert.equal(r.data.draws - before, 2);
  for (let i = 0; i < 40; i++) r.advance(60);
  const after = r.data.draws;
  r.advance(40);
  assert.equal(r.data.draws - after, 1);
});

test('both selectors, manual wrap, storage, mix changes and reduced motion agree', () => {
  const storage = new Map();
  const r = room({ reduced: true, storage });
  assert.equal(new Set(patterns.map(p => p.id)).size, 13);
  assert.equal(new Set(patterns.map(p => p.body)).size, 13);
  assert.deepEqual(r.element('pattern-choice').options.map(o => o.value), patterns.map(p => p.id));
  r.play(true);
  r.advance(80000);
  assert.equal(r.canvas.dataset.pattern, patterns[0].id);
  r.click('pattern-prev');
  assert.equal(r.canvas.dataset.pattern, 'liquid');
  r.click('pattern-next');
  assert.equal(r.canvas.dataset.pattern, patterns[0].id);
  const select = r.element('pattern-setting');
  select.value = 'silk';
  select.events.change();
  assert.equal(r.element('pattern-choice').value, 'silk');
  const next = room({ storage });
  next.window.setSoundroomShaderPalette([[0,0,0],[1,0,0],[0,1,0]], 'mix-two');
  next.play(true);
  next.advance(80000);
  assert.equal(next.canvas.dataset.pattern, 'silk');
  next.click('pattern-auto');
  assert.equal(storage.size, 0);
  assert.equal(next.element('pattern-setting').value, 'auto');
  assert.equal(patternState.readPattern({ get localStorage() { throw Error(); } }), -1);
});

test('bands clear on stale data or source change, and context recovery restores the choice', () => {
  const r = room();
  r.play(true);
  r.spectrum({ ...measured, bins: Array(48).fill(.8) });
  r.advance(50);
  assert.equal(r.data.bands.length, 48 * 64);
  assert.ok(r.data.bands.slice(0,48).every(n => n > 0));
  assert.equal(r.canvas.dataset.pointerActive, 'false');
  r.advance(1100);
  assert.ok(r.data.bands.every(n => n === 0));
  r.spectrum({ ...measured, bins: Array(48).fill(.8) });
  r.play(true, 'b');
  r.advance(50);
  assert.equal(r.canvas.dataset.pointerActive, 'true');
  assert.ok(r.data.bands.every(n => n === 0));
  r.click('patterns-open');
  r.click('pattern-next');
  const pattern = r.canvas.dataset.pattern;
  r.canvas.events.webglcontextlost({ preventDefault() {} });
  assert.equal(r.element('patterns-view').open, false);
  assert.equal(r.element('patterns-open').hidden, true);
  r.canvas.events.webglcontextrestored();
  assert.equal(r.element('patterns-open').hidden, false);
  assert.equal(r.canvas.dataset.pattern, pattern);
});

test('measured audio takes exclusive control from the pointer', () => {
  assert.equal(visualFrame(measured, { playing: true, age: 0 }).pointerWeight, 0);
  assert.equal(visualFrame(measured, { playing: true, age: 2000 }).pointerWeight, 1);
  assert.equal(visualFrame(measured, { playing: false, age: 0 }).pointerWeight, 1);
  assert.equal(visualFrame(null, { playing: true, age: 0 }).pointerWeight, 1);
  assert.equal(visualFrame(measured, { playing: true, age: 0, still: true }).pointerWeight, 0);
});

test('the original simplex shader remains available as Liquid', async () => {
  const source = await readFile(new URL('../public/soundroom/room-visuals.js', import.meta.url), 'utf8');
  assert.match(source, /float snoise\(vec2 v\)/);
  assert.match(source, /return 130\.0\*dot\(m,g\)/);
  assert.match(source, /body\*0\.72/);
  assert.match(source, /highlight\*0\.52/);
  assert.match(source, /u_pointerWeight/);
  assert.match(source, /frame\.pointerWeight/);
  assert.ok(patternState.patternIndex('liquid') >= 0);
});

test('each focus maps its own third of the log spectrum and rejects the other bands', () => {
  for (const [i, focus] of ['bass','mid','treble'].entries()) {
    const history = patternState.createHistory();
    const bins = Array(48).fill(1).fill(0, i * 16, (i+1) * 16);
    const result = history.update(measured, bins, focus, 0);
    assert.deepEqual(result.audio, Array(4).fill(measured[focus]));
    assert.ok(history.pixels.every(v => !v));
    assert.equal(result.hit, 0);
    assert.ok(history.update({ ...measured, [focus]: 1 }, Array(48).fill(1), focus, 70).hit > 0);
    assert.ok(history.pixels.slice(0,48).every(v => v > 0));
  }
});

test('visual history shifts only on new samples and resets on seek and focus change', () => {
  const storage = new Map();
  const r = room({ storage });
  r.play(true);
  r.spectrum({ ...measured, bins: Array(48).fill(.7) });
  r.advance(70);
  r.advance(70);
  assert.equal(r.data.bands[48], 0);
  r.spectrum({ ...measured, bins: Array(48).fill(.4) });
  r.advance(70);
  assert.ok(r.data.bands[48] > 0);
  const control = r.element('visual-response');
  control.value = 'treble';
  control.events.change();
  assert.equal(r.data.bands[48], 0);
  assert.equal(room({ storage }).element('visual-response').value, 'treble');
  r.play(true, 'a', 80);
  r.advance(70);
  assert.ok(r.data.bands.every(v => !v));
});

test('Auto can start the next pattern on a measured attack after 68 seconds', () => {
  const r = room();
  r.play(true);
  const initial = r.canvas.dataset.pattern;
  r.advance(68000);
  r.spectrum({ ...measured, bass: 0, level: 0 });
  r.advance(50);
  assert.equal(r.canvas.dataset.pattern, initial);
  r.spectrum(measured);
  r.advance(50);
  assert.notEqual(r.canvas.dataset.pattern, initial);
});
