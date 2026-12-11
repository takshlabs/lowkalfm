import assert from "node:assert/strict";
import test from "node:test";
import { storiesQuery, storyQuery, storySlugsQuery } from "../lib/sanity.ts";

test("the feed and route list do not fetch full articles", () => {
  assert.doesNotMatch(storySlugsQuery, /body|coverImage/);
  assert.match(storiesQuery, /pt::text\(body\)/);
  assert.doesNotMatch(storiesQuery, /body\[\]/);
});

test("only the requested story loads portable text and inline image URLs", () => {
  const slug = 'Lowkal "notes"';
  const query = storyQuery(slug);
  assert.ok(query.includes('slug.current == ' + JSON.stringify(slug) + '][0]'));
  assert.match(query, /body\[\]/);
  assert.match(query, /asset->\{url\}/);
});
