import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { handleChat, normalizePost } from "../server/chat/service.mjs";

const origin = "https://lowkalfm.in";
const message = () => ({ id: randomUUID(), name: "Listener", body: "Track ID?", mix: { slug: "redline-006", seconds: 73 }, reply: null });

test("two guests can enter independently and exchange a mix and reply", async () => {
  const messages = [], guests = [];
  const store = { history: async () => ({ messages }), post: async (value, guest) => { messages.push(value); guests.push(guest); } };
  const call = (cookie, post) => handleChat(new Request(origin + "/api/chat", {
    method: post ? "POST" : "GET", headers: { origin, cookie, "content-type": "application/json" }, body: post && JSON.stringify(post)
  }), { origin, store, secret: "isolated-test", address: "local" });
  const enter = async () => (await call("")).headers.get("set-cookie").split(";")[0];
  const alice = await enter(), bob = await enter();
  assert.notEqual(alice, bob);
  const first = message();
  assert.equal((await call(alice, first)).status, 200);
  const room = await (await call(bob)).json();
  assert.equal(room.messages[0].mix.seconds, 73);
  assert.equal((await call(bob, { ...message(), name: "Bob", reply: first.id })).status, 200);
  assert.equal((await (await call(alice)).json()).messages[1].reply, first.id);
  assert.notEqual(guests[0], guests[1]);
  assert.ok(guests.every(guest => !JSON.stringify(messages).includes(guest)));
});

test("guest messages cannot set badges, author keys, or server times", () => {
  const value = message();
  assert.deepEqual(normalizePost({ ...value, badge: "Moderator", guestKey: "x", created: "fake" }), value);
  assert.throws(() => normalizePost({ ...value, body: " " }));
  assert.throws(() => normalizePost({ ...value, id: [value.id] }));
  assert.throws(() => normalizePost({ ...value, reply: [value.id] }));
  assert.throws(() => normalizePost({ ...value, mix: { ...value.mix, seconds: -1 } }));
});

test("room retries, posting limits, moderation, and public history preserve guest boundaries", async () => {
  const { appendMessage, publicMessages } = await import("../server/chat/room.mjs");
  const first = message();
  const entries = appendMessage([], {}, first, "alice", "network", 1000);
  assert.equal(appendMessage(entries, {}, first, "alice", "network", 1001), entries);
  assert.throws(() => appendMessage(entries, {}, message(), "alice", "network", 2000), { status: 429 });
  assert.throws(() => appendMessage(entries, { muted: ["alice"] }, message(), "alice", "other", 9000), { status: 403 });
  assert.throws(() => appendMessage(entries, {}, first, "bob", "network", 9000), { status: 409 });
  const policy = { hidden: [first.id], members: [{ guest: "bob", name: "Resident", badge: "Artist" }] };
  assert.throws(() => appendMessage(entries, policy, { ...message(), reply: first.id }, "bob", "other", 9000), { status: 409 });
  const posts = appendMessage(entries, policy, message(), "bob", "other", 9100);
  const visible = publicMessages(posts, policy);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].badge, "Artist");
  assert.equal(visible[0].name, "Resident");
  assert.equal(visible[0].network, undefined);
  assert.equal(visible[0].guest, undefined);
});

test("concurrent posts reach both clients after a revision conflict and a retry", async () => {
  const { createRoomStore } = await import("../server/chat/sanity-store.mjs");
  let document = null, revision = 0, conflict = 0;
  const fetcher = async (raw, init) => {
    const url = new URL(raw);
    if (url.pathname.includes("/query/")) return Response.json({ result: url.searchParams.has("$slug") ? "published-mix" : document });
    const [write, ping] = JSON.parse(init.body).mutations;
    assert.equal(ping.createOrReplace._id, "lowkalChatActivity");
    if ((write.create && document) || (write.patch && write.patch.ifRevisionID !== document?._rev)) {
      conflict++; return new Response(null, { status: 409 });
    }
    document = { ...(write.create ?? document), ...write.patch?.set, _rev: String(++revision) };
    return Response.json({});
  };
  const options = { project: "test", dataset: "test", token: "test", fetcher };
  const a = createRoomStore(options), b = createRoomStore(options);
  const one = message(), two = message();
  await Promise.all([a.post(one, "a", "net"), b.post(two, "b", "net")]);
  assert.ok(conflict >= 1);
  await a.post(one, "a", "net");
  const { messages, events } = await b.history();
  assert.deepEqual(new Set(messages.map(post => post.id)), new Set([one.id, two.id]));
  assert.equal(messages[0].mix.seconds, 73);
  assert.equal(new URL(events).searchParams.get("includeResult"), "false");
  assert.equal(messages.some(post => "network" in post || "guest" in post), false);
});
