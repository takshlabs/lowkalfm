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
