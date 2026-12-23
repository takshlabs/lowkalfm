import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("..", import.meta.url);
const source = (path) => readFile(new URL(path, root), "utf8");

test("each mix route publishes complete social metadata", async () => {
  const page = await source("app/listen/archive/[slug]/page.tsx");

  assert.match(page, /title: pageTitle/);
  assert.match(page, /description: mix\.description/);
  assert.match(page, /type: "music\.song"/);
  assert.match(page, /card: "summary_large_image"/);
  assert.match(page, /socialImage/);
  assert.match(page, /alternates: \{ canonical \}/);
  assert.match(page, /<SoundroomCatalog initialMixSlug=\{slug\} autoplay/);
});

test("mixes use a branded card when available and the CMS artwork otherwise", async () => {
  const page = await source("app/listen/archive/[slug]/page.tsx");
  const sharedMix = await source("lib/shared-mix.ts");
  const sanity = await source("lib/sanity.ts");

  const previews = await source("lib/social-preview.ts");

  assert.match(page, /mixShareImages\.get\(mix\.slug\) \?\? mix\.imageUrl/);
  assert.match(previews, /"takezo-redline006", "\/social\/redline-v1\.jpg"/);
  assert.match(previews, /"lowkal-002-garden-city-gallivanting", "\/social\/garden-v1\.jpg"/);
  assert.match(sharedMix, /sanitySocialImageUrl\(mix\?\.thumbnail \?\? mix\?\.artwork/);
  assert.match(sanity, /url\.searchParams\.set\("fit", "crop"\)/);
  assert.match(sanity, /url\.searchParams\.set\("w", "1200"\)/);
  assert.match(sanity, /url\.searchParams\.set\("h", "630"\)/);
});

test("mix selection replaces the address with the stable share route", async () => {
  const catalog = await source("components/SoundroomCatalog.tsx");

  assert.match(catalog, /`\/listen\/archive\/\$\{encodeURIComponent\(slug\)\}`/);
  assert.match(catalog, /window\.history\.replaceState\(window\.history\.state, "", mixPath\(slug\)\)/);
});
