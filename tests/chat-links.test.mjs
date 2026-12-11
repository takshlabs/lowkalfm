import assert from "node:assert/strict";
import test from "node:test";
import { mixFromLink } from "../lib/chat.ts";

test("chat accepts home, Soundroom and archive links and ignores other sites", () => {
  const origin = "https://lowkalfm.in";
  assert.equal(mixFromLink(origin + "/?mix=redline", origin), "redline");
  assert.equal(mixFromLink(origin + "/listen?mix=redline", origin), "redline");
  assert.equal(mixFromLink(origin + "/listen/archive/redline/", origin), "redline");
  assert.equal(mixFromLink("https://other.example/?mix=redline", origin), null);
  assert.equal(mixFromLink(origin + "/listen/archive/%ZZ", origin), null);
});
