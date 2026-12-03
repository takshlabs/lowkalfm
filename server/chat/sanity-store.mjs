import { randomUUID } from "node:crypto";
import { ChatError } from "./service.mjs";
import { appendMessage, publicMessages } from "./room.mjs";

const roomId = "lowkal.chat.room";
const tickId = "lowkalChatActivity";

export function createRoomStore({ project, dataset, token, fetcher = fetch }) {
  const base = "https://" + project + ".api.sanity.io/v2026-08-24/data/";
  const query = new URL(base + "query/" + dataset);
  query.searchParams.set("perspective", "raw");
  query.searchParams.set("query", '*[_id==$room][0]');
  query.searchParams.set("$room", JSON.stringify(roomId));
  const events = new URL(base + "listen/" + dataset);
  events.searchParams.set("query", '*[_id=="lowkalChatActivity"]');
  events.searchParams.set("includeResult", "false");
  events.searchParams.set("visibility", "query");
  const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
  const read = async () => {
    const res = await fetcher(query, { headers, cache: "no-store", signal: AbortSignal.timeout(6500) });
    if (!res.ok) throw new Error("Chat read failed");
    return (await res.json()).result;
  };
  return {
    async history() {
      const room = await read();
      return { messages: publicMessages(room?.entries ?? [], room?.policy ?? {}), events: events.href };
    },
    async post(message, guest, network) {
      if (message.mix) {
        const lookup = new URL(base + "query/" + dataset);
        lookup.searchParams.set("perspective", "published");
        lookup.searchParams.set("query", '*[_type=="mix" && published==true && parked!=true && slug.current==$slug][0]._id');
        lookup.searchParams.set("$slug", JSON.stringify(message.mix.slug));
        const res = await fetcher(lookup, { headers, signal: AbortSignal.timeout(5000) });
        if (!res.ok) throw new Error("Catalogue unavailable");
        if (!(await res.json()).result) throw new ChatError(400, "That mix is no longer published.");
      }
      for (let attempt = 0; attempt < 4; attempt++) {
        const room = await read();
        const entries = room?.entries ?? [];
        const next = appendMessage(entries, room?.policy ?? {}, message, guest, network);
        if (entries === next) return;
        const write = room
          ? { patch: { id: roomId, ifRevisionID: room._rev, set: { entries: next } } }
          : { create: { _id: roomId, _type: "chatRoom", entries: next } };
        const mutations = [write, { createOrReplace: { _id: tickId, _type: "chatActivity", nonce: randomUUID() } }];
        const res = await fetcher(base + "mutate/" + dataset + "?visibility=sync", {
          method: "POST", headers, body: JSON.stringify({ mutations }), signal: AbortSignal.timeout(9000)
        });
        if (res.ok) return;
        if (res.status !== 409) throw new Error("Chat write failed");
      }
      throw new ChatError(409, "The room is busy. Send again.");
    }
  };
}
