import { sitePath } from "./site-path";
import type { ChatMessage } from "./chat";

const endpoint = sitePath("/api/chat");
const sentEvent = "lowkal:chat-sent";

export async function sendChatMessage(id: string, message: Pick<ChatMessage, "name" | "body" | "mix" | "reply">) {
  const response = await fetch(endpoint, {
    method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, ...message }), signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error ?? "Could not send. Your message is still here.");
  }
  window.dispatchEvent(new Event(sentEvent));
}

/** The welcome event closes the gap between the first snapshot and the subscription. */
export function watchChat(onMessages: (messages: ChatMessage[]) => void, onStatus: (status: string) => void) {
  const controller = new AbortController();
  let fetching = false;
  let queued = false;
  let stream: EventSource | undefined;
  let connected = false;
  let needsRefresh = true;
  async function refresh() {
    if (controller.signal.aborted || document.visibilityState === "hidden") return;
    if (fetching) { queued = true; return; }
    fetching = true;
    try {
      const result = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]) });
      if (!result.ok) throw new Error("Room unavailable");
      const data = await result.json();
      if (controller.signal.aborted) return;
      if (!Array.isArray(data.messages)) throw new Error("Room unavailable");
      onMessages(data.messages);
      needsRefresh = false;
      onStatus("");
      if (!stream && data.events && typeof EventSource !== "undefined" && !document.hidden) {
        stream = new EventSource(data.events);
        stream.addEventListener("welcome", () => { connected = true; void refresh(); });
        stream.addEventListener("mutation", refresh);
        stream.onerror = () => { connected = false; };
      }
    } catch {
      needsRefresh = true;
      if (!controller.signal.aborted) onStatus("Chat is reconnecting…");
    } finally {
      fetching = false;
      if (queued) { queued = false; void refresh(); }
    }
  }
  function visible() {
    if (document.visibilityState === "visible") { void refresh(); return; }
    stream?.close();
    stream = undefined;
    connected = false;
  }
  onStatus("Connecting…");
  void refresh();
  // Also repairs a missed event when the browser suspends a background tab.
  const timer = window.setInterval(() => { if (!connected || needsRefresh) visible(); }, 3500);
  document.addEventListener("visibilitychange", visible);
  window.addEventListener(sentEvent, refresh);
  window.addEventListener("online", refresh);
  return () => {
    controller.abort(); stream?.close(); window.clearInterval(timer);
    document.removeEventListener("visibilitychange", visible);
    window.removeEventListener(sentEvent, refresh); window.removeEventListener("online", refresh);
  };
}
