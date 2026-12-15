import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as listenOrder from "../lib/listen-order.ts";
import * as handoff from "../lib/mix-handoff.ts";
import * as playback from "../lib/audio-playback.ts";

// Exercise the real provider callbacks without a browser or network. React hooks
// retain state between explicit renders; media promises and events are controlled.
function harness(search = "", savedState = null, extraRecords = []) {
  const slots = []; let cursor = 0; let effects = []; let value; let tree;
  const records = [
    { slug: "one", title: "One", artist: "Test", artwork: "/one.png", series: "Test", duration: 100, startOffset: 10, playback: { provider: "cloudflare", url: "/one.mp3" } },
    { slug: "two", title: "Two", artist: "Test", artwork: "/two.png", series: "Test", duration: 120, startOffset: 0, playback: { provider: "cloudflare", url: "/two.mp3" } },
    ...extraRecords,
  ];
  const getRecord = slug => records.find(record => record.slug === slug);
  const hook = factory => { const index = cursor++; slots[index] ??= factory(); return slots[index]; };
  const react = {
    createContext: () => ({ Provider: "provider" }),
    useState(initial) { const slot = hook(() => ({ value: initial })); return [slot.value, next => { slot.value = typeof next === "function" ? next(slot.value) : next; }]; },
    useRef: initial => hook(() => ({ current: initial })),
    useMemo: fn => fn(), useCallback: fn => fn,
    useEffect(fn, deps) { const slot = hook(() => ({})); if (!slot.deps || deps.some((item, i) => item !== slot.deps[i])) { effects.push(() => { slot.cleanup?.(); slot.cleanup = fn(); }); slot.deps = deps; } },
  };
  const requests = []; const messages = []; const listeners = {}; const documentListeners = {}; const timers = new Map(); const storage = new Map(); let timerId = 0;
  if (savedState) storage.set("lowkal.player.v1", JSON.stringify(savedState));
  class MediaElement {
    constructor() { this.paused = false; this.listeners = {}; }
    addEventListener(name, fn) { this.listeners[name] = fn; }
    removeEventListener(name) { delete this.listeners[name]; }
    pause() { this.paused = true; this.listeners.pause?.(); }
  }
  const audio = { paused: true, ended: false, readyState: 0, duration: NaN, currentTime: 0, volume: .82,
    getAttribute: () => "/one.mp3", removeAttribute() {},
    play() { this.paused = false; return new Promise((resolve, reject) => requests.push({ resolve, reject })); },
    pause() { this.paused = true; }, load() { this.readyState = 0; },
  };
  const window = { location: { origin: "https://lowkalfm.in", search }, localStorage: { getItem: key => storage.get(key) ?? null, setItem(key, value) { storage.set(key, value); } }, screen: { width: 390, height: 844 }, matchMedia: () => ({ matches: true }), frames: [{ postMessage: message => messages.push(message) }],
    addEventListener: (name, fn) => { listeners[name] = fn; }, removeEventListener() {}, setTimeout: fn => { timers.set(++timerId, fn); return timerId; }, clearTimeout: id => timers.delete(id), setInterval: fn => { timers.set(++timerId, fn); return timerId; }, clearInterval: id => timers.delete(id) };
  const analysis = { setElement() {}, activate() {}, dispose() {}, read() {} };
  const compiled = { exports: {} };
  const code = ts.transpileModule(readFileSync(new URL("../components/AudioProvider.tsx", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const jsx = (type, props) => { if (type === "provider") value = props.value; return { type, props }; };
  runInNewContext(code, { exports: compiled.exports, require(name) {
    if (name === "react") return react;
    if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
    if (name === "@/lib/mix-handoff") return handoff;
    if (name === "@/lib/listen-order") return listenOrder;
    if (name === "@/lib/audio-playback") return playback;
    if (name === "@/lib/audio-analysis") return { createAudioAnalysis: () => analysis, isAnalysisSource: () => false, startAnalysisBridge: () => () => {}, startMixerBridge: () => () => {} };
    if (name === "@/lib/site-path") return { sitePath: path => path };
    if (name === "./ListenContentProvider") return { useListenContent: () => ({ records, getRecord, beginListen: async () => null, recordListen: () => {} }) };
    throw new Error(name);
  }, window, navigator: { maxTouchPoints: 1 }, document: { addEventListener: (name, fn) => { (documentListeners[name] ??= []).push(fn); }, removeEventListener() {} }, HTMLMediaElement: MediaElement, URLSearchParams, queueMicrotask, console, setTimeout, clearTimeout });
  function render() { cursor = 0; effects = []; tree = compiled.exports.AudioProvider({ children: null }); const media = tree.props.children.find?.(child => child?.type === "audio"); media?.props.ref(audio); effects.forEach(fn => fn()); return value; }
  render(); render();
  const mediaProps = () => tree.props.children.find(child => child?.type === "audio")?.props;
  return { render, audio, requests, messages, storage, listeners, documentListeners, MediaElement, expire() { [...timers.values()].forEach(fn => fn()); timers.clear(); }, get value() { return value; }, mediaProps, event(name, target = audio) { mediaProps()?.[name]?.({ currentTarget: target }); } };
}

test("a shared page URL selects its mix without starting playback", () => {
  const h = harness("?mix=two");

  assert.equal(h.value.activeRecord.slug, "two");
  assert.equal(h.value.isPlaying, false);
  assert.equal(h.requests.length, 0);
});

test("toggle cancels loading intent before the playing event", () => {
  const h = harness();
  h.value.togglePlayback();
  h.value.togglePlayback();
  assert.equal(h.audio.paused, true);
  h.render();
  assert.equal(h.value.isLoading, false);
});

test("metadata during a pending native start does not issue another play request", () => {
  const h = harness();
  h.value.togglePlayback();
  assert.equal(h.requests.length, 1);

  h.audio.duration = 100;
  h.audio.readyState = 1;
  h.event("onLoadedMetadata");
  assert.equal(h.requests.length, 1);
});

test("loading that never completes gives a retry instead of an endless spinner", () => {
  const h = harness();
  h.value.togglePlayback(); h.render(); h.expire(); h.render();
  assert.equal(h.value.isLoading, false);
  assert.equal(h.audio.paused, true);
  assert.equal(typeof h.value.error, "string");
});

test("playing an already running record does not leave it loading", () => {
  const h = harness();
  h.audio.readyState = 4; h.audio.paused = false;
  h.value.playRecord("one"); h.render();
  assert.equal(h.value.isLoading, false);
  assert.equal(h.value.isPlaying, true);
});

test("a queued zero seek overrides the record offset at metadata", () => {
  const h = harness();
  h.value.seek(0);
  h.audio.duration = 100; h.audio.readyState = 1;
  h.event("onLoadedMetadata");
  assert.equal(h.audio.currentTime, 0);
});

test("a committed seek stays authoritative until the media reports the new position", () => {
  const h = harness();
  h.value.seek(75); h.render();
  h.audio.currentTime = 30;
  h.event("onTimeUpdate"); h.render();
  assert.equal(h.value.currentTime, 75);

  h.audio.currentTime = 75.6;
  h.event("onTimeUpdate"); h.render();
  assert.equal(h.value.currentTime, 75.6);
});

test("a replacement source resumes from the last observed timeline position", () => {
  const h = harness();
  h.audio.duration = 100;
  h.audio.currentTime = 55;
  h.event("onTimeUpdate"); h.render();
  h.event("onLoadedMetadata");
  assert.equal(h.audio.currentTime, 55);
});

test("retry waits for metadata so playback cannot begin at a stale source position", () => {
  const h = harness();
  h.audio.readyState = 1;
  h.audio.currentTime = 55;
  h.value.retryPlayback();
  assert.equal(h.requests.length, 0);
});

test("a late event from a replaced native element cannot change the active session", () => {
  const h = harness();
  const oldProps = h.mediaProps();
  h.value.playRecord("two"); h.render();
  oldProps.onError({ currentTarget: { paused: true, currentTime: 0 } });
  h.render();
  assert.equal(h.value.activeRecord.slug, "two");
  assert.equal(h.value.error, null);
  assert.equal(h.value.isLoading, true);
});

test("an unexpected current-element pause makes the next transport action resume", () => {
  const h = harness();
  h.value.togglePlayback();
  h.audio.paused = true;
  h.event("onPause"); h.render();
  h.value.togglePlayback();
  assert.equal(h.requests.length, 2);
});

test("a reader audio element takes over from the Lowkal player", () => {
  const h = harness();
  h.value.togglePlayback();
  const readerAudio = new h.MediaElement();
  h.documentListeners.play.at(-1)({ target: readerAudio });
  h.render();
  assert.equal(h.audio.paused, true);
  assert.equal(h.value.isExternalMediaPlaying, true);
});

test("an old play rejection cannot cancel a newer play request", async () => {
  const h = harness();
  h.value.togglePlayback(); h.value.togglePlayback(); h.value.togglePlayback();
  h.requests[0].reject(new Error("old"));
  await Promise.resolve();
  h.render();
  assert.equal(h.value.isLoading, true);
  assert.equal(h.value.error, null);
});

test("ended playback advances to the next record when repeat is off", () => {
  const h = harness();
  h.audio.currentTime = 100; h.audio.duration = 100; h.audio.readyState = 1; h.audio.ended = true;
  h.event("onEnded"); h.render();
  assert.equal(h.value.activeRecord.slug, "two");
  assert.equal(h.value.repeatMode, "off");
});

test("media failure exposes retry and publishes the same error to the iframe", () => {
  const h = harness();
  h.event("onError"); h.render();
  assert.equal(typeof h.value.error, "string");
  assert.equal(h.value.isLoading, false);
  assert.equal(h.messages.at(-1).state.error, h.value.error);
  h.value.retryPlayback(); h.render();
  assert.equal(h.value.error, null);
  assert.equal(h.value.isLoading, true);
  assert.equal(h.messages.at(-1).state.isLoading, true);
});

test("provider exposes authoritative queue navigation and playback modes", () => {
  const h = harness();
  assert.equal(h.value.repeatMode, "off");
  h.value.playNext(); h.render();
  assert.equal(h.value.activeRecord.slug, "two");
  h.value.playPrevious(); h.render();
  assert.equal(h.value.activeRecord.slug, "one");
  h.value.toggleShuffle(); h.value.cycleRepeatMode(); h.render();
  assert.equal(h.value.isShuffled, true);
  assert.equal(h.value.repeatMode, "all");
});

test("next mix after a page refresh keeps restored playback paused", () => {
  const h = harness("", { slug: "one", currentTime: 65, volume: 82 });
  assert.equal(h.value.currentTime, 65);
  assert.equal(h.value.isPlaying, false);

  h.value.playNext(); h.render();
  assert.equal(h.value.activeRecord.slug, "two");
  h.audio.getAttribute = () => "/two.mp3";
  h.audio.duration = 120;
  h.event("onLoadedMetadata"); h.render();
  assert.equal(h.value.currentTime, 0);
  assert.equal(h.value.isLoading, false);
  assert.equal(h.value.isPlaying, false);
  assert.equal(h.audio.paused, true);
  assert.equal(h.requests.length, 0);
});

test("next and previous mix keep playback paused after the user pauses", () => {
  const h = harness();
  h.value.togglePlayback();
  h.value.togglePlayback(); h.render();
  h.value.playNext(); h.render();
  assert.equal(h.value.activeRecord.slug, "two");
  assert.equal(h.value.isLoading, false);
  h.value.playPrevious(); h.render();
  assert.equal(h.value.activeRecord.slug, "one");
  h.audio.duration = 100;
  h.event("onLoadedMetadata"); h.render();
  assert.equal(h.value.isPlaying, false);
  assert.equal(h.value.isLoading, false);
  assert.equal(h.audio.paused, true);
  assert.equal(h.requests.length, 1);
});

for (const playing of [false, true]) {
  test(`next and previous mix keep a ${playing ? "playing" : "loading"} play request active`, () => {
    const h = harness();
    h.value.togglePlayback();
    if (playing) h.event("onPlaying");
    h.render();
    h.value.playNext(); h.render();
    assert.equal(h.value.activeRecord.slug, "two");
    assert.equal(h.value.isLoading, true);
    h.value.playPrevious(); h.render();
    assert.equal(h.value.activeRecord.slug, "one");
    assert.equal(h.value.isLoading, true);
    h.audio.duration = 100;
    h.event("onLoadedMetadata");
    assert.equal(h.requests.length, 2);
  });
}

test("mute is authoritative and preserves the selected volume", () => {
  const h = harness();
  assert.equal(h.value.isMuted, false);
  h.value.toggleMuted(); h.render();
  assert.equal(h.value.isMuted, true);
  assert.equal(h.audio.muted, true);
  assert.equal(h.value.volume, 82);
  h.value.toggleMuted(); h.render();
  assert.equal(h.audio.muted, false);
  assert.equal(h.value.volume, 82);
});

test("volume changes persist immediately while paused", () => {
  const h = harness();
  h.value.setVolume(43);
  const saved = JSON.parse(h.storage.get("lowkal.player.v1"));
  assert.equal(saved.volume, 43);
});

test("mute changes persist immediately while paused", () => {
  const h = harness();
  h.value.toggleMuted();
  const saved = JSON.parse(h.storage.get("lowkal.player.v1"));
  assert.equal(saved.muted, true);
  assert.equal(saved.volume, 82);
});

test("queue mode changes persist immediately while paused", () => {
  const h = harness();
  h.value.toggleShuffle();
  let saved = JSON.parse(h.storage.get("lowkal.player.v1"));
  assert.equal(saved.shuffled, true);
  h.render();
  h.value.cycleRepeatMode();
  saved = JSON.parse(h.storage.get("lowkal.player.v1"));
  assert.equal(saved.repeatMode, "all");
  assert.deepEqual(saved.shuffleOrder, ["one", "two"]);
  h.render();
  h.value.toggleShuffle();
  saved = JSON.parse(h.storage.get("lowkal.player.v1"));
  assert.equal(saved.shuffled, false);
  assert.equal(saved.shuffleOrder, undefined);
});

test("sleep deadline persists immediately so mobile suspension cannot erase it", () => {
  const h = harness();
  h.value.setSleepTimer(15);
  const saved = JSON.parse(h.storage.get("lowkal.player.v1"));
  assert.equal(saved.sleepTimer, 15);
  assert.ok(saved.sleepDeadline > Date.now());
});

test("returning from mobile background enforces an overdue sleep deadline", () => {
  const source = readFileSync(new URL("../components/AudioProvider.tsx", import.meta.url), "utf8");
  assert.match(source, /if \(!document\.hidden && typeof sleepTimer === "number" && sleepDeadlineRef\.current !== null && Date\.now\(\) >= sleepDeadlineRef\.current\)/);
  assert.match(source, /persist\(currentTimeRef\.current, \{ sleepTimer: null, sleepDeadline: null \}\)/);
});

test("sleep timer expiry pauses without selecting another record", () => {
  const h = harness();
  h.value.setSleepTimer(15); h.render();
  assert.equal(h.value.sleepTimerMinutes, 15);
  h.expire(); h.render();
  assert.equal(h.audio.paused, true);
  assert.equal(h.value.activeRecord.slug, "one");
  assert.equal(h.value.sleepTimerMinutes, null);
});

test("provider retries a saved restore after the catalog hydrates", () => {
  const source = readFileSync(new URL("../components/AudioProvider.tsx", import.meta.url), "utf8");
  assert.match(source, /const didRestoreRef = useRef\(false\)/);
  assert.match(source, /if \(didRestoreRef\.current \|\| !firstRecord\.slug\) return/);
  assert.match(source, /if \(!saved\) \{[\s\S]*?setActiveSlug\(firstRecord\.slug\)/);
  assert.match(source, /if \(!getRecord\(saved\.slug\)\) return;/);
  assert.match(source, /didRestoreRef\.current = true/);
});

test("all delayed playback starts claim cross-tab ownership", () => {
  const source = readFileSync(new URL("../components/AudioProvider.tsx", import.meta.url), "utf8");
  const playerStart = source.indexOf("new YT.Player");
  const onReady = source.slice(source.indexOf("onReady:", playerStart), source.indexOf("onStateChange:", playerStart));
  assert.match(onReady, /playMedia\(\)/);
  assert.doesNotMatch(onReady, /target\.playVideo\(\)/);
  assert.match(source, /comparePlaybackClaims/);
  assert.match(source, /PLAYBACK_CLAIM_STORAGE_KEY/);
});

test("Soundroom commands must originate from the mounted Soundroom iframe", () => {
  const source = readFileSync(new URL("../components/AudioProvider.tsx", import.meta.url), "utf8");
  assert.match(source, /function isSoundroomFrameSource/);
  assert.match(source, /if \(!isSoundroomFrameSource\(event\.source\)\) return;/);
});

test("stale YouTube callbacks cannot mutate a replacement source", () => {
  const source = readFileSync(new URL("../components/AudioProvider.tsx", import.meta.url), "utf8");
  const youtubeEvents = source.slice(source.indexOf("events: {", source.indexOf("new YT.Player")), source.indexOf("}\n      });", source.indexOf("new YT.Player")));
  assert.match(source, /const ownsCurrentSession = \(\) => active && youtubeSessionRef\.current === session && sourceKeyRef\.current === activeSourceKey/);
  assert.match(youtubeEvents, /if \(!ownsCurrentSession\(\)\) return;/);
  assert.match(source, /if \(sourceKeyRef\.current !== sourceKey\) return null;/);
});

test("Cloudflare errors do not switch playback providers", () => {
  const source = readFileSync(new URL("../components/AudioProvider.tsx", import.meta.url), "utf8");
  const start = source.lastIndexOf("onError={() =>");
  const onError = source.slice(start, source.indexOf("<track kind=", start));
  assert.doesNotMatch(onError, /youtube|setFailedAudioUrl|resumeAtRef/);
});

test("an idle YouTube pre-cue failure does not present playback failure before a play request", () => {
  const source = readFileSync(new URL("../components/AudioProvider.tsx", import.meta.url), "utf8");
  const start = source.indexOf("onError: () =>", source.indexOf("new YT.Player"));
  const onError = source.slice(start, source.indexOf("}\n        }\n      });", start));
  assert.match(source, /const youtubeFailureRef = useRef<string \| null>\(null\)/);
  assert.match(onError, /youtubeFailureRef\.current = "This video could not play\. Try again\."/);
  assert.match(onError, /if \(autoplayRef\.current\) setError\(youtubeFailureRef\.current\)/);
  assert.doesNotMatch(onError, /setError\("This video could not play\. Try again\."\)/);
});

test("a chat moment starts the selected mix at the captured time", () => {
  const h = harness();
  h.value.playRecord("two", true, 73);
  h.render();
  h.audio.getAttribute = () => "/two.mp3";
  h.audio.duration = 120;
  h.audio.readyState = 1;
  h.event("onLoadedMetadata");
  h.render();
  assert.equal(h.value.activeRecord.slug, "two");
  assert.equal(h.audio.currentTime, 73);
  h.value.playRecord("two", true, 31);
  assert.equal(h.audio.currentTime, 31);
});

test("the player and Soundroom preview the same set and cancel the cue after a seek", () => {
  const h = harness();
  h.audio.duration = 100; h.audio.readyState = 1;
  h.event("onLoadedMetadata"); h.render();
  h.value.togglePlayback(); h.event("onPlaying"); h.render();
  h.value.toggleShuffle(); h.render();
  assert.equal(h.messages.at(-1).state.nextMixLabel, "Two");
  assert.equal(h.value.comingUp, null);
  h.value.seek(90); h.render();
  assert.equal(h.value.comingUp, "Two");
  assert.equal(h.messages.at(-1).state.comingUp, "Two");
  h.value.seek(50); h.render();
  assert.equal(h.value.comingUp, null);
  h.value.seek(92); h.render();
  h.event("onEnded"); h.render();
  assert.equal(h.value.activeRecord.title, "Two");
  assert.equal(h.messages.at(-1).state.nextMixLabel, null);
});

test("no next set is announced for sleep at end or repeat one", () => {
  const h = harness();
  h.value.setSleepTimer("end"); h.render();
  assert.equal(h.messages.at(-1).state.nextMixLabel, null);
  h.value.setSleepTimer(null); h.render();
  h.value.cycleRepeatMode(); h.render();
  assert.equal(h.messages.at(-1).state.nextMixLabel, "Two");
  h.value.cycleRepeatMode(); h.render();
  assert.equal(h.messages.at(-1).state.nextMixLabel, null);
});

test("reloading during a handoff restores the selected set and preserves the queue", () => {
  const third = {
    slug: "three", title: "Three", artist: "Guest", series: "Test", duration: 90,
    startOffset: 12, playback: { provider: "cloudflare", url: "/three.wav" },
  };
  const h = harness("", null, [third]);
  h.value.toggleShuffle();
  h.render();
  // The guest follows "one" because Shuffle prefers a different artist.
  assert.equal(h.messages.at(-1).state.nextMixLabel, "Guest");
  h.audio.ended = true;
  h.event("onEnded");

  const saved = JSON.parse(h.storage.get("lowkal.player.v1"));
  assert.equal(saved.slug, "three");
  assert.equal(saved.currentTime, 12);
  assert.deepEqual(saved.shuffleOrder, ["one", "three", "two"]);

  const reloaded = harness("", saved, [third]);
  assert.equal(reloaded.value.activeRecord.slug, "three");
  assert.equal(reloaded.value.currentTime, 12);
  assert.equal(reloaded.value.isShuffled, true);
  assert.equal(reloaded.messages.at(-1).state.nextMixLabel, "Test");
  assert.equal(reloaded.requests.length, 0);

  reloaded.value.playPrevious();
  reloaded.render();
  assert.equal(reloaded.value.activeRecord.slug, "one");
});

test("Shuffle restores the saved order around new, removed and duplicate entries", () => {
  const third = {
    slug: "three", title: "Three", artist: "Guest", series: "Test", duration: 90,
    playback: { provider: "cloudflare", url: "/three.wav" },
  };
  const h = harness("", {
    slug: "two", shuffled: true, shuffleOrder: ["two", "removed", "two", "one", null, 4],
  }, [third]);

  assert.equal(h.messages.at(-1).state.nextMixLabel, "One");
  h.value.playNext();
  h.render();
  assert.equal(h.value.activeRecord.slug, "one");
  assert.equal(h.messages.at(-1).state.nextMixLabel, "Guest");
  h.value.playNext();
  h.render();
  assert.equal(h.value.activeRecord.slug, "three");
  assert.equal(h.messages.at(-1).state.nextMixLabel, null);
});

test("a saved Shuffle setting without an order still queues another mix", () => {
  const h = harness("", { slug: "two", shuffled: true, shuffleOrder: "invalid" });
  assert.equal(h.value.isShuffled, true);
  assert.equal(h.messages.at(-1).state.nextMixLabel, "One");
  h.value.playNext();
  h.render();
  assert.equal(h.value.activeRecord.slug, "one");
  assert.equal(h.requests.length, 0);
});
