import test from "node:test";
import assert from "node:assert/strict";
import { crateKey, crateRecords, readSaved, surpriseMix, toggleSaved } from "../lib/crate.ts";

test("the crate keeps the newest bookmark first and reads changes from other tabs", () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, raw) => data.set(key, raw) };
  assert.equal(toggleSaved(storage, "a"), true);
  assert.deepEqual(readSaved(data.get(crateKey)), ["a"]);
  data.set(crateKey, '["b","a"]');
  toggleSaved(storage, "c");
  assert.deepEqual(readSaved(data.get(crateKey)), ["c", "b", "a"]);
  assert.equal(toggleSaved(storage, "b"), false);
  assert.deepEqual(readSaved(data.get(crateKey)), ["c", "a"]);
});

test("corrupt data cannot create bookmarks and a storage failure is reported", () => {
  for (const raw of [null, "{", "{}", "12", "false"]) assert.deepEqual(readSaved(raw), []);
  assert.deepEqual(readSaved('[null,0,"",{},"a","a","b"]'), ["a", "b"]);
  assert.throws(() => toggleSaved({ getItem: () => null, setItem() { throw new Error("Storage disabled"); } }, "a"), /Storage disabled/);
});

test("saved mixes and cue lists cannot restore a removed or hidden record", () => {
  const a = { slug: "a", showOnHome: true };
  const b = { slug: "b", showInSoundroom: true };
  const c = { slug: "c", showInArchive: true };
  const { visible, mixes } = crateRecords([a, b, c, { slug: "hidden" }], ["b", "hidden", "missing", "a"]);
  assert.deepEqual(visible, [a, b, c]);
  assert.deepEqual(mixes, [b, a]);
});

test("surprise playback stays within the selection and skips the current and unavailable mixes", () => {
  const a = { slug: "a", playback: {} };
  const b = { slug: "b", playback: {} };
  const c = { slug: "c", playback: {} };
  const offline = { slug: "offline" };
  assert.equal(surpriseMix([a, offline, b, c], "a", () => 0), b);
  assert.equal(surpriseMix([a, b, c, offline], "a", () => .99), c);
  assert.equal(surpriseMix([offline], "a"), undefined);
  assert.equal(surpriseMix([b], "a"), b);
});
