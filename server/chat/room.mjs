import { ChatError } from "./service.mjs";

// Keep one bounded conversation. The store must compare revisions on each write.
export const roomLimit = 120;
export function publicMessages(entries, moderation) {
  const hidden = new Set(moderation.hidden ?? []);
  return entries.filter(entry => !hidden.has(entry.id)).map(entry => {
    const { id, name, body, mix, created, reply, badge } = entry;
    return { id, name, body, mix, created, reply, ...(badge ? { badge } : {}) };
  });
}

export function appendMessage(entries, moderation, message, guest, network, now = Date.now()) {
  const existing = entries.find(entry => entry.id === message.id);
  if (existing) {
    if (existing.guest === guest) return entries;
    throw new ChatError(409, "Send the message again.");
  }
  if (moderation.muted?.includes(guest)) throw new ChatError(403, "Posting is paused for this guest.");
  const member = moderation.members?.find(person => person.guest === guest);
  const name = member?.name || message.name;
  const reservedNames = ["admin", "moderator", "lowkal", "lowkal.fm", ...(moderation.members ?? []).map(person => person.name)];
  const fold = value => value.normalize("NFKC").toLowerCase().trim();
  if (!member && reservedNames.some(item => fold(item) === fold(name))) throw new ChatError(400, "Choose another nickname.");
  const recent = entries.filter(entry => now - Date.parse(entry.created) < 60000);
  if (recent.some(entry => entry.guest === guest && now - Date.parse(entry.created) < 4000) ||
      recent.filter(entry => entry.network === network).length >= 20) {
    throw new ChatError(429, "Give the room a moment before posting again.");
  }
  if (message.reply && (!entries.some(entry => entry.id === message.reply) || moderation.hidden?.includes(message.reply))) {
    throw new ChatError(409, "That message is no longer in the room. Remove the reply and try again.");
  }
  const badge = member && ["Artist", "Moderator"].includes(member.badge) ? member.badge : null;
  return [...entries, { ...message, name, guest, network, created: new Date(now).toISOString(), badge }].slice(-roomLimit);
}
