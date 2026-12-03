import { useCallback, useEffect, useState } from "react";
import { useClient } from "sanity";
import { Box, Button, Card, Flex, Heading, Stack, Text } from "@sanity/ui";
import type { ChatMessage } from "../../lib/chat";

type Member = { guest: string; name: string; badge: "Artist" | "Moderator" };
type Policy = { hidden?: string[]; muted?: string[]; members?: Member[] };
type Room = { _rev: string; entries: Array<ChatMessage & { guest: string }>; policy?: Policy };
const roomId = "lowkal.chat.room";

export function ChatModeration() {
  const client = useClient({ apiVersion: "2026-08-24" });
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const next = await client.getDocument<Room>(roomId);
    setRoom(next ?? null);
  }, [client]);

  useEffect(() => {
    function refresh() { void load().catch(() => setError("Could not load the room.")); }
    refresh();
    const updates = client.listen('*[_id == $id]', { id: roomId }, { includeResult: false }).subscribe({ next: refresh, error: refresh });
    return () => updates.unsubscribe();
  }, [client, load]);

  async function save(policy: Policy) {
    if (!room || busy) return;
    setBusy(true); setError("");
    const live = new Set(room.entries.map(entry => entry.id));
    try {
      await client.transaction()
        .patch(roomId, patch => patch.ifRevisionId(room._rev).set({ policy: { ...policy, hidden: policy.hidden?.filter(id => live.has(id)) ?? [] } }))
        .createOrReplace({ _id: "lowkalChatActivity", _type: "chatActivity", nonce: crypto.randomUUID() })
        .commit({ visibility: "sync" });
      await load();
    } catch { setError("Could not save. Refresh the room and try again."); }
    finally { setBusy(false); }
  }

  const policy = room?.policy ?? {};
  function toggle(items: string[] = [], item: string) {
    return items.includes(item) ? items.filter(existing => existing !== item) : [...items, item];
  }
  return <Box padding={4} style={{ height: "100%", overflowY: "auto" }}><Stack gap={4}>
    <Heading>Chat moderation</Heading>
    <Text size={1}>Confirm the artist’s identity before you assign a badge.</Text>
    <Button text="Refresh" mode="ghost" onClick={() => void load().catch(() => setError("Could not refresh."))} />
    {error && <Text role="alert">{error}</Text>}
    {!room?.entries.length && <Text>No messages yet.</Text>}
    {room?.entries.slice().reverse().map(post => {
      const hidden = policy.hidden?.includes(post.id);
      const muted = policy.muted?.includes(post.guest);
      const member = policy.members?.find(person => person.guest === post.guest);
      function setBadge(badge?: Member["badge"]) {
        const members = (policy.members ?? []).filter(person => person.guest !== post.guest);
        if (badge) members.push({ name: post.name, guest: post.guest, badge });
        void save({ ...policy, members });
      }
      return <Card key={post.id} border padding={3}><Stack gap={3}>
        <Text weight="bold">{post.name} · {new Date(post.created).toLocaleString()}</Text>
        <Text>{post.body}</Text>
        <Flex gap={2} wrap="wrap">
          <Button disabled={busy} text={hidden ? "Show message" : "Hide message"} onClick={() => void save({ ...policy, hidden: toggle(policy.hidden, post.id) })} />
          <Button disabled={busy} text={muted ? "Unmute guest" : "Mute guest"} onClick={() => void save({ ...policy, muted: toggle(policy.muted, post.guest) })} />
          {member ? <Button disabled={busy} text="Remove badge" onClick={() => setBadge()} /> : <>
            <Button disabled={busy} text="Artist badge" onClick={() => setBadge("Artist")} />
            <Button disabled={busy} text="Moderator badge" onClick={() => setBadge("Moderator")} />
          </>}
        </Flex>
      </Stack></Card>;
    })}
  </Stack></Box>;
}
