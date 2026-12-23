import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render(pathname) {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${pathname}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(`http://localhost${pathname}`, {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

const routes = [
  ["/", /The city has a frequency/i],
  ["/listen", /Lowkal Soundroom/i],
  ["/read", /Stories from/i],
  ["/go-out", /Selected by Lowkal/i],
];

for (const [pathname, expectedText] of routes) {
  test(`server-renders ${pathname}`, async () => {
    const response = await render(pathname);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

    const html = await response.text();
    assert.match(html, expectedText);
    assert.match(html, /LOWKAL\.FM/i);
    assert.match(html, /Soundroom/i);
    assert.doesNotMatch(html, /lowkal-fm-vol-01|lowkal-002-garden-city-gallivanting/);
  });
}

test("the home page publishes the branded link preview in the head", async () => {
  const response = await render("/");
  const head = (await response.text()).split("</head>", 1)[0];

  assert.match(head, /property="og:title" content="Lowkal\.fm"/);
  assert.match(head, /property="og:description" content="Underground electronic music palate from 🇮🇳"/);
  assert.match(head, /property="og:url" content="https:\/\/lowkalfm\.in\/?"/);
  assert.match(head, /property="og:image" content="https:\/\/lowkalfm\.in\/social\/home-v1\.jpg"/);
});

test("unlisted desk page stays off public navigation", async () => {
  const response = await render("/desk");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /noindex/i);
  assert.match(html, /LOWKAL\.FM/i);
  assert.match(html, /link-desk/);
  assert.doesNotMatch(html, /class="header-nav"/);
  assert.doesNotMatch(html, /class="site-footer"/);
  assert.doesNotMatch(html, /class="lowkal-player/);
  assert.doesNotMatch(html, /href="\/listen"/);
  assert.doesNotMatch(html, /href="\/read"/);
  assert.doesNotMatch(html, /href="\/go-out"/);
  assert.doesNotMatch(html, /href="\/"/);
});

test("keeps the original Soundroom as a standalone archive asset", async () => {
  const soundroom = await readFile(new URL("../public/soundroom/index.html", import.meta.url), "utf8");
  const mixes = JSON.parse(await readFile(new URL("../public/soundroom/mixes.json", import.meta.url), "utf8"));

  assert.match(soundroom, /Enter Archive/i);
  assert.match(soundroom, /id="screen-home"/i);
  assert.match(soundroom, /id="screen-archive"/i);
  assert.equal(mixes[0].title, "Redline 006");
  assert.equal(mixes[0].dj, "Takezo");
});
