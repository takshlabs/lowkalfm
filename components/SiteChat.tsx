"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { Music2, Play, Reply, Send, X } from "lucide-react";
import { chatOpenEvent, mixFromLink, type ChatMessage, type MixReference } from "@/lib/chat";
import { sendChatMessage, watchChat } from "@/lib/chat-client";
import { formatTime } from "@/lib/content";
import { indexMixes, searchMixes } from "@/lib/mix-search";
import { sitePath } from "@/lib/site-path";
import { useAudioControls } from "./AudioProvider";
import { useListenContent } from "./ListenContentProvider";
import { SiteLink } from "./SiteLink";

function readName() {
  try {
    const saved = localStorage.getItem("lowkal:chat:name");
    if (saved) return saved;
  } catch { /* The room also works with storage disabled. */ }
  return `Listener ${crypto.getRandomValues(new Uint16Array(1))[0]}`;
}

export function SiteChat() {
  const pathname = usePathname();
  const allowed = !/^\/(?:studio|desk)(?:\/|$)/.test(pathname ?? "");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [mix, setMix] = useState<MixReference | null>(null);
  const [reply, setReply] = useState<ChatMessage | null>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState("Connecting…");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const follow = useRef(true);
  const pending = useRef<{ key: string; id: string } | null>(null);
  const busy = useRef(false);
  const { activeRecord, getCurrentTime, playRecord } = useAudioControls();
  const { records, getRecord } = useListenContent();
  const show = open && allowed;
  const close = useCallback(() => {
    setOpen(false);
    trigger.current?.focus();
  }, []);

  useEffect(() => {
    function activate(event?: Event) {
      const reference = (event as CustomEvent<MixReference> | undefined)?.detail;
      trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (reference) { setMix(reference); setQuery(null); }
      setName(previous => previous || readName());
      setOpen(true);
    }
    window.addEventListener(chatOpenEvent, activate);
    if (new URLSearchParams(location.search).get("chat") === "1") activate();
    return () => window.removeEventListener(chatOpenEvent, activate);
  }, []);

  useEffect(() => {
    if (!show) return;
    panel.current?.focus();
    follow.current = true;
    function escape(event: KeyboardEvent) { if (event.key === "Escape") close(); }
    window.addEventListener("keydown", escape);
    const stop = watchChat(setMessages, setStatus);
    return () => { stop(); window.removeEventListener("keydown", escape); };
  }, [show, close]);

  useEffect(() => {
    if (show && follow.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages, show]);

  const searching = query !== null;
  const searchIndex = useMemo(() => searching ? indexMixes(records) : [], [records, searching]);
  const messagesById = useMemo(() => new Map(messages.map(message => [message.id, message])), [messages]);
  if (!show) return null;
  const attached = mix ? getRecord(mix.slug) : undefined;
  const matches = query === null ? [] : searchMixes(searchIndex, query).slice(0, 12);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!body.trim() || !name.trim() || busy.current) return;
    busy.current = true;
    setSending(true);
    setError("");
    const message = { name: name.trim(), body: body.trim(), mix, reply: reply?.id ?? null };
    const key = JSON.stringify(message);
    if (pending.current?.key !== key) pending.current = { key, id: crypto.randomUUID() };
    try {
      await sendChatMessage(pending.current.id, message);
      try { localStorage.setItem("lowkal:chat:name", message.name); } catch { /* Optional. */ }
      pending.current = null;
      follow.current = true;
      setBody(""); setReply(null); setMix(null); setQuery(null);
      input.current?.focus();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not send. Try again.");
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  function attach(reference: MixReference) {
    setMix(reference); setQuery(null); input.current?.focus();
  }

  return (
    <section ref={panel} role="dialog" aria-labelledby="chat-title" tabIndex={-1} className="site-chat">
      <header className="chat-heading">
        <h2 id="chat-title">Lowkal chat</h2>
        <button type="button" className="chat-icon" onClick={close} aria-label="Close chat"><X /></button>
      </header>
      <div ref={list} className="chat-feed" role="log" aria-label="Messages" aria-live="polite" onScroll={() => {
        const feed = list.current;
        if (feed) follow.current = feed.scrollHeight - feed.clientHeight - feed.scrollTop < 55;
      }}>
        {messages.length === 0 && !status && <p className="chat-empty">What are you listening to? Share a mix or ask for a track ID.</p>}
        {messages.map(message => {
          const record = message.mix ? getRecord(message.mix.slug) : undefined;
          const parent = message.reply ? messagesById.get(message.reply) : undefined;
          return <article key={message.id} className="chat-post">
            <div className="chat-by"><strong>{message.name}</strong>{message.badge && <b>{message.badge}</b>}
              <time dateTime={message.created}>{new Date(message.created).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</time>
            </div>
            {message.reply && <blockquote>{parent ? parent.name + " · " + parent.body : "Earlier message"}</blockquote>}
            <p>{message.body}</p>
            {message.mix && <div className="chat-reference">
              {record ? <SiteLink href={sitePath("/listen/archive/" + encodeURIComponent(record.slug))}>{record.artist} · {record.title}</SiteLink> : <span>Mix unavailable</span>}
              {record?.playback && <button type="button" onClick={() => playRecord(record.slug, true, message.mix?.seconds ?? undefined)}><Play size={13} />{message.mix.seconds === null ? "Play mix" : "Play from " + formatTime(message.mix.seconds)}</button>}
            </div>}
            <button className="chat-reply" type="button" disabled={sending} onClick={() => { setReply(message); setMix(message.mix); setQuery(null); input.current?.focus(); }}><Reply size={13} /> Reply</button>
          </article>;
        })}
      </div>
      {status && <p className="chat-status" role="status">{status}</p>}
      <form className="chat-compose" onSubmit={submit}>
        <fieldset disabled={sending}>
          <label className="chat-name">Nickname <input value={name} onChange={event => setName(event.target.value)} maxLength={28} required autoComplete="off" /></label>
          {reply && <div className="chat-chip">Reply to {reply.name}<button type="button" aria-label="Remove reply" onClick={() => setReply(null)}><X size={14} /></button></div>}
          {mix && <div className="chat-chip"><Music2 size={14} /><span>{attached?.title ?? mix.slug}</span>
            {mix.seconds !== null && <button type="button" title="Remove timestamp" onClick={() => setMix({ ...mix, seconds: null })}>{formatTime(mix.seconds)} ×</button>}
            <button type="button" aria-label="Remove mix" onClick={() => setMix(null)}><X size={14} /></button></div>}
          <div className="chat-entry"><textarea ref={input} aria-label="Message" placeholder="Write a message…" rows={2} maxLength={600} required value={body}
            onChange={event => setBody(event.target.value)}
            onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }}
            onPaste={event => { const slug = mixFromLink(event.clipboardData.getData("text"), location.origin); if (slug && getRecord(slug)) { event.preventDefault(); attach({ slug, seconds: null }); } }} />
            <button type="submit" className="chat-send" aria-label="Send message" disabled={!body.trim() || !name.trim()}><Send size={19} /></button>
          </div>
          <div className="chat-tools">
            <button type="button" aria-expanded={query !== null} onClick={() => setQuery(query === null ? "" : null)}>Add mix</button>
            {activeRecord.playback && <button type="button" onClick={() => attach({ slug: activeRecord.slug, seconds: Math.floor(getCurrentTime()) })}>Discuss this moment</button>}
          </div>
          {query !== null && <div className="chat-search"><input aria-label="Find a mix by artist, title, genre or track" placeholder="Find an artist or mix…" value={query} onChange={event => setQuery(event.target.value)} />
            <div>{matches.map(({ record }) => <button type="button" key={record.slug} onClick={() => attach({ slug: record.slug, seconds: null })}>{record.artist} · {record.title}</button>)}{!matches.length && <p>No matching mixes.</p>}</div>
          </div>}
        </fieldset>
        {error && <p className="chat-error" role="alert">{error}</p>}
      </form>
    </section>
  );
}
