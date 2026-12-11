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

test("the social image uses the CMS thumbnail without a generated treatment", async () => {
  const page = await source("app/listen/archive/[slug]/page.tsx");
  const sharedMix = await source("lib/shared-mix.ts");
  const sanity = await source("lib/sanity.ts");

  assert.match(page, /const socialImage = mix\.imageUrl/);
  assert.match(sharedMix, /sanitySocialImageUrl\(mix\?\.thumbnail \?\? mix\?\.artwork/);
  assert.match(sanity, /url\.searchParams\.set\("fit", "crop"\)/);
  assert.match(sanity, /url\.searchParams\.set\("w", "1200"\)/);
  assert.match(sanity, /url\.searchParams\.set\("h", "630"\)/);
  assert.doesNotMatch(page, /\/social\/mixes\//);
  await assert.rejects(source("scripts/generate-mix-social-images.mjs"));
});

test("mix selection replaces the address with the stable share route", async () => {
  const catalog = await source("components/SoundroomCatalog.tsx");

  assert.match(catalog, /`\/listen\/archive\/\$\{encodeURIComponent\(slug\)\}`/);
  assert.match(catalog, /window\.history\.replaceState\(window\.history\.state, "", mixPath\(slug\)\)/);
});
