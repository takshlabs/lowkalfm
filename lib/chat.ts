export type MixReference = { slug: string; seconds: number | null };
export type ChatMessage = {
  id: string;
  name: string;
  body: string;
  created: string;
  mix: MixReference | null;
  reply: string | null;
  badge?: "Artist" | "Moderator";
};

export const chatOpenEvent = "lowkal:open-chat";

export function openChat(mix?: MixReference) {
  window.dispatchEvent(new CustomEvent(chatOpenEvent, { detail: mix }));
}

export function mixFromLink(text: string, origin: string): string | null {
  try {
    const url = new URL(text.trim());
    if (url.origin !== origin && url.origin !== "https://lowkalfm.in") return null;
    if (url.pathname === "/" || url.pathname === "/listen" || url.pathname === "/listen/") return url.searchParams.get("mix");
    const match = /^\/listen\/archive\/([^/]+)\/?$/.exec(url.pathname);
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}
