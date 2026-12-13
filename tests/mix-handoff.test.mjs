import assert from "node:assert/strict";
import test from "node:test";
import { createHandoffOrder, profileKey } from "../lib/mix-handoff.ts";
import { collectProfiles, measureEdges } from "../scripts/mix-profiles.ts";

const mix = (slug, extra = {}) => ({
  slug, artist: slug, artistSlugs: [slug], tracks: [], genres: [],
  playback: { provider: "cloudflare", url: slug }, ...extra,
});
const bass = [0.85, 0.1, 0.05, -15];
const treble = [0.01, 0.09, 0.9, -15];
const waveform = {
  version: 2, duration: 120, peaks: Array(12).fill(1),
  bands: {
    bass: [0, 0, .3, .3, .3, .3, .3, 0, 0, 0, 0, 0],
    mids: Array(12).fill(0),
    highs: [.8, .8, 0, 0, 0, 0, 0, .1, .1, .1, 0, 0],
  },
};

test("measurements respect the playback offset and ignore silent tails", () => {
  assert.deepEqual(measureEdges(waveform, 20), { intro: [1, 0, 0, -10], outro: [0, 0, 1, -20] });
  assert.equal(measureEdges(waveform, 120), undefined);
  assert.equal(measureEdges({ ...waveform, version: 1 }, 0), undefined);
  assert.equal(measureEdges({ ...waveform, bands: { ...waveform.bands, highs: Array(12).fill(0) } }, 20), undefined);
});

test("build reads only the matching R2 waveform files and tolerates missing data", async () => {
  const base = "https://lowkal-audio-sync.lowkal-audio-737a.workers.dev/audio/mixes/";
  const files = ["a.wav", "b.flac", "bad.wav", "empty.wav"];
  const requests = [];
  const masters = [...files.map(file => ({ url: base + file, offset: 20 })),
    { url: "https://example.org/audio/mixes/other.wav" }, { url: base + "cover.jpg" }];
  const profiles = await collectProfiles(masters, new AbortController().signal, async (endpoint, options) => {
    requests.push(endpoint);
    assert.equal(options.redirect, "error");
    if (endpoint.includes("bad")) return new Response(null, { status: 404 });
    if (endpoint.includes("empty")) return Response.json({});
    return Response.json(waveform);
  });
  assert.deepEqual(requests, files.map(file => base + file + ".spectrum-v2.json"));
  assert.equal(Object.keys(profiles).length, 2);
  assert.deepEqual(profiles[profileKey(base + "a.wav", 20)].intro, [1, 0, 0, -10]);
  assert.equal(profiles[profileKey(base + "a.wav", 0)], undefined);
  assert.equal(profiles[profileKey(base + "replacement.wav", 20)], undefined);
});

test("shuffle joins the outro to the next intro, including after a change of sound", () => {
  const records = ["one", "three", "two", "four"].map(slug => mix(slug));
  const profiles = Object.fromEntries([
    ["one", treble, bass], ["two", bass, treble], ["three", treble, bass], ["four", [.5, .5, 0, -35], bass],
  ].map(([slug, intro, outro]) => [profileKey(slug), { intro, outro }]));
  assert.deepEqual(createHandoffOrder(records, "one", profiles, () => 0), ["one", "two", "three", "four"]);
  assert.equal(records[1].slug, "three");
});

test("a closing credit connects to the next DJ or to an opening track", () => {
  const first = mix("first", { tracks: [{ artist: "Unrelated" }, {}, {}, { artist: "Mélo" }] });
  const match = mix("second", { tracks: [{ artist: "Melo" }] });
  const other = mix("other", { tracks: [{ artist: "Unrelated" }, {}, {}, { artist: "Mélo" }] });
  const order = records => createHandoffOrder(records, "first", {}, () => 0);
  assert.equal(order([first, match, other])[1], "second");
  assert.equal(order([first, match, other, mix("melo")])[1], "melo");
});

test("shuffle favors a fresh artist over B2B overlap and uses genre aliases without waveforms", () => {
  const first = mix("one", { genres: ["Drum + bass"], tracks: [{ artist: "Unknown" }] });
  const b2b = mix("duo", { artistSlugs: ["one", "other"], genres: ["DnB"] });
  const other = mix("other", { tracks: [{ artist: "Unknown" }] });
  const similar = mix("guest", { genres: ["d&b"] });
  const duplicate = mix("reissue", { playback: first.playback });
  assert.equal(createHandoffOrder([first, similar, b2b, other, duplicate], "one", {}, () => 0)[1], "guest");
});

test("shuffle stays varied, keeps the selected mix and uses each slug once", () => {
  const records = ["a", "b", "c", "b", "d"].map(slug => mix(slug));
  const order = seed => createHandoffOrder(records, "c", {}, () => seed);
  assert.notDeepEqual(order(0), order(.99));
  assert.equal(order(0)[0], "c");
  assert.deepEqual(order(0).sort(), ["a", "b", "c", "d"]);
  assert.deepEqual(createHandoffOrder([], "missing"), []);
});
