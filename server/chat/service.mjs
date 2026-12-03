import { createHmac, randomUUID } from "node:crypto";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const controls = /[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u; // eslint-disable-line no-control-regex
const isText = (value, max) => typeof value === "string" && value.trim() && value.length <= max && !controls.test(value);

export class ChatError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function normalizePost(input) {
  if (!input || typeof input.id !== "string" || !uuid.test(input.id) || !isText(input.name, 28) || /\s{2,}|[\r\n\t]/.test(input.name) || !isText(input.body, 600)) {
    throw new ChatError(400, "Use a nickname and a message of up to 600 characters.");
  }
  const mix = input.mix;
  if (mix != null && (typeof mix.slug !== "string" || !/^[\p{L}\p{N}_-]{1,180}$/u.test(mix.slug) ||
    (mix.seconds !== null && (!Number.isSafeInteger(mix.seconds) || mix.seconds < 0 || mix.seconds > 604800)))) {
    throw new ChatError(400, "Choose a mix from the catalogue.");
  }
  if (input.reply != null && (typeof input.reply !== "string" || !uuid.test(input.reply))) throw new ChatError(400, "Choose a message to reply to.");
  return { id: input.id, name: input.name.trim(), body: input.body.trim(), mix: mix ? { slug: mix.slug, seconds: mix.seconds } : null, reply: input.reply ?? null };
}

function json(status, body, cookie) {
  const headers = { "Content-Type": "application/json", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (cookie) headers["Set-Cookie"] = cookie;
  return new Response(JSON.stringify(body), { status, headers });
}

export async function handleChat(request, { store, secret, address, origin }) {
  if (!secret) return json(503, { error: "Chat is temporarily unavailable." });
  const signedKey = (scope, value) => createHmac("sha256", secret).update(scope + ":" + value).digest("hex");
  const cookieName = origin.startsWith("https:") ? "__Host-lowkal-chat" : "lowkal-chat";
  const stored = request.headers.get("cookie")?.split(/;\s*/).find(part => part.startsWith(cookieName + "="))?.slice(cookieName.length + 1);
  const guest = stored && uuid.test(stored) ? stored : randomUUID();
  const cookie = stored === guest ? undefined : cookieName + "=" + guest + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=15552000" + (origin.startsWith("https:") ? "; Secure" : "");
  try {
    if (request.method === "GET") return json(200, await store.history(), cookie);
    if (request.method !== "POST") return json(405, { error: "Method unavailable." });
    if (request.headers.get("origin") !== origin || request.headers.get("content-type")?.split(";")[0] !== "application/json") {
      return json(403, { error: "Send your message from Lowkal." });
    }
    if (!stored || !uuid.test(stored)) return json(409, { error: "Open the room before you send a message." }, cookie);
    const message = normalizePost(await request.json().catch(() => null));
    const guestKey = signedKey("guest", guest);
    await store.post(message, guestKey, signedKey("network", address));
    return json(200, { id: message.id });
  } catch (error) {
    if (error instanceof ChatError) return json(error.status, { error: error.message });
    return json(503, { error: "Could not reach the room. Try again." });
  }
}
