import assert from "node:assert/strict";
import test from "node:test";
import { indexMixes, searchMixes } from "../lib/mix-search.ts";

const index = indexMixes([
  { artist: "Takezo", series: "Vol. 1", title: "Redline", genres: ["Drum+Bass", "Breaks"], tracks: [
    { artist: "MIDIval PunditZ", title: "Koyaliya" }, { title: "Wind" }
  ] },
  { artist: "Mélo", series: "Vol. 2", title: "Basement", genres: ["UK Garage"] },
  { artist: "B2B", series: "Vol. 3", title: "রাত", genres: ["Drum + bass"] }
]);

test("archive and chat use the same genre spellings and retain catalogue order", () => {
  for (const q of ["d&b", "DnB", "drum and bass", "drum+bass"]) {
    assert.deepEqual(searchMixes(index, q).map(item => item.record.artist), ["Takezo", "B2B"]);
  }
  assert.equal(searchMixes(index, "ukg melo")[0].record.title, "Basement");
  assert.equal(searchMixes(index, "রাত")[0].record.artist, "B2B");
  assert.equal(searchMixes(index, "  ").length, 3);
});

test("a track lookup can include the DJ name and identifies the same track", () => {
  assert.equal(searchMixes(index, "takezo koyaliya")[0].track.artist, "MIDIval PunditZ");
  assert.equal(searchMixes(index, "midival wind").length, 0);
  assert.equal(searchMixes(index, "no match").length, 0);
});
