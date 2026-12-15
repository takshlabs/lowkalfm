import { patterns } from './patterns.js';

const preference = 'lowkal.soundroom.pattern.v1';
export const cycleSeconds = 75;
export const fadeSeconds = 2;

export function patternIndex(id) {
  return patterns.findIndex((pattern) => pattern.id === id);
}

export function readPattern(scope) {
  try {
    return patternIndex(scope.localStorage.getItem(preference));
  } catch {
    return -1;
  }
}

export function savePattern(scope, index) {
  try {
    if (index < 0) scope.localStorage.removeItem(preference);
    else scope.localStorage.setItem(preference, patterns[index].id);
  } catch { /* The selection still works for this visit. */ }
}

export function mixPattern(key) {
  let hash = 0;
  for (const char of String(key)) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return hash % patterns.length;
}

export function stepPattern(index, step) {
  return (index + patterns.length + step) % patterns.length;
}

// Band boundaries correspond to 250 Hz and 2 kHz on the 48-bin log scale.
const ranges = { bass: [0, 16], mid: [16, 32], treble: [32, 48] };
const focusKey = 'lowkal.soundroom.focus.v1';

export function readFocus(scope) {
  try {
    const key = scope.localStorage.getItem(focusKey);
    if (Object.hasOwn(ranges, key)) return key;
  } catch { /* Storage can be disabled. */ }
  return 'all';
}

export function saveFocus(scope, focus) {
  try { scope.localStorage.setItem(focusKey, focus); } catch { /* Session only. */ }
}

// Row zero holds the newest spectrum. Keep 64 rows in one 3 KiB texture.
export function createHistory() {
  const pixels = new Uint8Array(48 * 64);
  let lastRow = -Infinity;
  let lastSample = -Infinity;
  let baseline = null;
  let hit = 0;
  function reset() {
    pixels.fill(0);
    lastRow = lastSample = -Infinity;
    baseline = null;
    hit = 0;
  }
  function update(frame, bins, focus, time) {
    if (!frame.available) {
      reset();
      return { audio: [0,0,0,0], hit: 0 };
    }
    const range = ranges[focus];
    const drive = range ? frame[focus] : frame.bass*.6 + frame.level*.4;
    const audio = range ? [drive, drive, drive, drive] : [frame.bass, frame.mid, frame.treble, frame.level];
    if (time === lastSample) return { audio, hit };
    if (time - lastSample > 1000) reset();
    const dt = (time - lastSample) / 1000;
    lastSample = time;
    baseline ??= drive;
    const attack = Math.min(1, Math.max(0, (drive - baseline - .045) * 4));
    hit = Math.max(attack, hit * Math.exp(-dt * 6));
    baseline += (drive - baseline) * (1 - Math.exp(-dt * 3));
    if (time - lastRow >= 60) {
      pixels.copyWithin(48, 0, pixels.length - 48);
      lastRow = time;
    }
    for (let i = 0; i < 48; i++) {
      const bin = range ? range[0] + Math.floor(i * (range[1] - range[0]) / 48) : i;
      const value = bins?.[bin] ?? 0;
      pixels[i] = value ? Math.round(pixels[i]*.58 + value*255*.42) : 0;
    }
    return { audio, hit };
  }
  return { pixels, reset, update };
}
