"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { SiteIcon } from "@/components/SiteIcon";
import { chatOpenEvent, mixFromLink, type ChatMessage, type MixReference } from "@/lib/chat";
import { sendChatMessage, watchChat } from "@/lib/chat-client";
import Image from "next/image";
import { sanityImageUrl } from "@/lib/sanity";
import { formatTime } from "@/lib/content";
import { indexMixes, searchMixes } from "@/lib/mix-search";
import { sitePath } from "@/lib/site-path";
import { useAudioControls } from "./AudioProvider";
import { useListenContent } from "./ListenContentProvider";
import { SiteLink } from "./SiteLink";

const stickers = ["RELOAD!", "BIG TUNE", "ID?", "WHEEL IT", "BASS FACE", "ONE MORE"];
const clock = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });

function Stamp({ text }: { text: string }) {
  return <span className={"room-stamp stamp-" + stickers.indexOf(text)}>{text}</span>;
}

function Cover({ url }: { url: string }) {
  return <Image width={40} height={40} src={sanityImageUrl(url, 100)} alt="" />;
}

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
  const panel = useRef<HTMLDialogElement>(null);
  const [tray, setTray] = useState<"stickers" | "name" | null>(null);
  const [nickname, setNickname] = useState("");
  const [unread, setUnread] = useState(0);
  const [cooldown, setCooldown] = useState(0);
  const lastId = useRef<string | undefined>(undefined);
  const toolsButton = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const follow = useRef(true);
  const pending = useRef<{ key: string; id: string } | null>(null);
  const busy = useRef(false);
  const { activeRecord, getCurrentTime, playRecord, togglePlayback, isPlaying, isLoading, retryPlayback, error: playbackError } = useAudioControls();
  const { records, getRecord } = useListenContent();
  const show = open && allowed;
  const close = useCallback(() => {
    panel.current?.close();
    setOpen(false);
    setTray(null); setQuery(null); setUnread(0);
    trigger.current?.focus();
  }, []);

  useEffect(() => {
    function activate(event?: Event) {
      const reference = (event as CustomEvent<MixReference> | undefined)?.detail;
      trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (reference) { setMix(reference); setQuery(null); setTray(null); }
      setName(previous => previous || readName());
      setOpen(true);
    }
    window.addEventListener(chatOpenEvent, activate);
    if (new URLSearchParams(location.search).get("chat") === "1") activate();
    return () => window.removeEventListener(chatOpenEvent, activate);
  }, []);

  useEffect(() => {
    if (!show) return;
    const dialog = panel.current!;
    const mobile = window.matchMedia("(max-width: 680px)");
    const viewport = window.visualViewport;
    function fit() {
      dialog.style.setProperty("--room-height", (viewport?.height ?? innerHeight) + "px");
      dialog.style.setProperty("--room-top", (viewport?.offsetTop ?? 0) + "px");
    }
    function display() {
      dialog.close();
      if (mobile.matches) dialog.showModal();
      else dialog.show();
      fit();
      dialog.querySelector("button")?.focus({ preventScroll: true });
    }
    display();
    mobile.addEventListener("change", display);
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    follow.current = true;
    const stop = watchChat(next => {
      const previous = next.findIndex(item => item.id === lastId.current);
      if (!follow.current && next.length && lastId.current !== next.at(-1)?.id) {
        setUnread(count => count + (previous < 0 ? next.length : next.length - previous - 1));
      }
      lastId.current = next.at(-1)?.id;
      setMessages(next);
    }, setStatus);
    return () => {
      stop();
      dialog.close();
      mobile.removeEventListener("change", display);
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
    };
  }, [show]);

  const searching = query !== null;
  useEffect(() => {
    if (!show || !list.current) return;
    const feed = list.current;
    const pin = () => { if (follow.current) feed.scrollTop = feed.scrollHeight; };
    pin();
    const observer = new ResizeObserver(pin);
    observer.observe(feed);
    return () => observer.disconnect();
  }, [messages, show, searching]);

  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => setCooldown(value => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const drawer = query !== null || tray !== null;
  useEffect(() => {
    if (drawer) panel.current?.querySelector("input")?.focus();
  }, [drawer, tray]);

  const searchIndex = useMemo(() => searching ? indexMixes(records) : [], [records, searching]);
  const messagesById = useMemo(() => new Map(messages.map(message => [message.id, message])), [messages]);
  if (!show) return null;
  const attached = mix ? getRecord(mix.slug) : undefined;
  const matches = query === null ? [] : searchMixes(searchIndex, query).slice(0, 12);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!body.trim() || !name.trim() || busy.current || cooldown || drawer) return;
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
      setCooldown(4); setUnread(0);
      setBody(""); setReply(null); setMix(null); setQuery(null);
      if (panel.current?.open) input.current?.focus();
    } catch (reason) {
      setError(reason instanceof Error && reason.name === "Error" ? reason.message : "Could not send. Your draft is safe. Try again.");
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  function dismiss() {
    setTray(null); setQuery(null);
    toolsButton.current?.focus();
  }

  function attach(reference: MixReference) {
    setMix(reference); setQuery(null); setTray(null);
    input.current?.focus();
  }

  function moment() {
    return { slug: activeRecord.slug, seconds: Math.floor(getCurrentTime()) };
  }

  function suggest(text: string) {
    if (text === "ID?" && !mix && activeRecord.playback) setMix(moment());
    setBody(previous => previous.trim() ? previous.trimEnd() + " " + text : text);
    setTray(null);
    input.current?.focus();
  }

  const featured = activeRecord.playback && !drawer;
  const transport = playbackError ? "Retry" : isLoading ? "Cancel loading" : isPlaying ? "Pause" : "Play";
  const cleanName = nickname.trim().replace(/\s+/g, " ");

  return (
    <dialog ref={panel} aria-labelledby="chat-title" className="site-chat"
      onCancel={event => { event.preventDefault(); if (drawer) dismiss(); else close(); }}
      onKeyDown={event => {
        if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
        event.preventDefault();
        if (drawer) dismiss(); else close();
      }}>
      <header className="room-head">
        <Image className="room-mark" src={sitePath("/icons/icon-192.png")} width={34} height={34} alt="" />
        <h2 id="chat-title">Room chat</h2>
        <button type="button" className="room-name" disabled={sending} aria-label={"Edit nickname, " + name}
          onClick={() => { setNickname(name); setQuery(null); setTray("name"); }}>
          <span>{name}</span><SiteIcon name="pen" size={13} />
        </button>
        <button type="button" className="room-icon" onClick={close} aria-label="Close chat"><SiteIcon name="close" /></button>
      </header>

      {featured && <div className="room-now">
        <button type="button" className="room-cover" aria-label={transport + " " + activeRecord.title}
          onClick={playbackError ? retryPlayback : togglePlayback}>
          <Cover url={activeRecord.artwork} />
          {isLoading ? <SiteIcon name="close" /> : isPlaying ? <SiteIcon name="play-pause" /> : <SiteIcon name="play-button" />}
        </button>
        <div><small>{playbackError ? "Retry audio" : isLoading ? "Loading" : isPlaying ? "Now playing" : "On deck"}</small>
          <strong>{activeRecord.title}</strong></div>
        <button type="button" disabled={sending} className="room-cue" onClick={() => attach(moment())}>
          <SiteIcon name="timer" size={16} /> Tag moment
        </button>
      </div>}

      <div className="room-middle" hidden={drawer}>
        <div ref={list} className="room-feed" role="log" aria-label="Messages" aria-live="polite" onScroll={event => {
          const feed = event.currentTarget;
          follow.current = feed.scrollHeight - feed.clientHeight - feed.scrollTop < 40;
          if (follow.current) setUnread(0);
        }}>
          {!messages.length && !status && <div className="room-empty">
            <div className="room-empty-art" aria-hidden="true">
              <div className="room-disc"><SiteIcon name="disc" /></div>
            </div>
            <h3>First one in?</h3>
            <p>Ask for a track ID or give the DJ a rewind.</p>
            <div>{["ID?", "RELOAD!"].map(text => <button key={text} type="button" disabled={sending || !!body.trim()}
              onClick={() => suggest(text)}><Stamp text={text} /></button>)}</div>
          </div>}
          {messages.map(message => {
            const record = message.mix ? getRecord(message.mix.slug) : undefined;
            const parent = message.reply ? messagesById.get(message.reply) : undefined;
            const date = new Date(message.created);
            const tone = Array.from(message.name).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 4;
            return <article className="room-post" id={"post-" + message.id} key={message.id} tabIndex={-1}>
              <span className={"room-avatar tone-" + tone} aria-hidden="true">{Array.from(message.name)[0]}</span>
              <div>
                <div className="room-author"><strong>{message.name}</strong>
                  {message.badge && <b>{message.badge}</b>}
                  <time dateTime={message.created} title={date.toLocaleString()}>{date.toDateString() === new Date().toDateString() ? clock.format(date) : date.toLocaleDateString(undefined, { day: "numeric", month: "short" })}</time>
                </div>
                {message.reply && <button type="button" className="room-quote" disabled={!parent} onClick={() => {
                  const target = document.getElementById("post-" + message.reply);
                  target?.focus({ preventScroll: true }); target?.scrollIntoView({ block: "center" });
                }}>{parent ? parent.name + " · " + parent.body : "Earlier message"}</button>}
                {stickers.includes(message.body) ? <Stamp text={message.body} /> : <p>{message.body}</p>}
                {message.mix && (record ? <div className="room-reference">
                  <Cover url={record.artwork} />
                  <SiteLink href={sitePath("/listen/archive/" + encodeURIComponent(record.slug))} onClick={close}>{record.title}</SiteLink>
                  {record.playback && <button type="button" onClick={() => playRecord(record.slug, true, message.mix?.seconds ?? undefined)}>
                    <SiteIcon name="play-button" size={14} />{message.mix.seconds === null ? "Play" : formatTime(message.mix.seconds)}
                  </button>}
                </div> : <small>Mix unavailable</small>)}
              </div>
              <button type="button" className="room-icon" disabled={sending} aria-label={"Reply to " + message.name}
                onClick={() => { setReply(message); setMix(message.mix); input.current?.focus(); }}><SiteIcon name="corner-left-up" size={16} /></button>
            </article>;
          })}
        </div>
        {unread > 0 && <button type="button" className="room-unread" onClick={() => {
          follow.current = true; setUnread(0);
          if (list.current) list.current.scrollTop = list.current.scrollHeight;
        }}><SiteIcon name="arrow-down" size={15} /> {unread} new</button>}
      </div>

      {drawer && <section className="room-drawer">
        <header><strong>{searching ? "Pick a mix" : tray === "name" ? "Your nickname" : "Stickers"}</strong>
          <button className="room-icon" type="button" aria-label="Back to messages" onClick={dismiss}><SiteIcon name="close" size={20} /></button>
        </header>
        {tray === "name" && <form onSubmit={event => {
          event.preventDefault();
          if (!cleanName) return;
          setName(cleanName);
          try { localStorage.setItem("lowkal:chat:name", cleanName); } catch { /* Optional. */ }
          setError(""); dismiss();
        }}>
          <input aria-label="Nickname" value={nickname} onChange={event => setNickname(event.target.value)} maxLength={28} onFocus={event => event.target.select()} />
          <button disabled={!cleanName} type="submit"><SiteIcon name="check" size={17} /> Save</button>
        </form>}
        {tray === "stickers" && <>
          <p>Pick a sticker to add it to your draft.</p>
          <div className="room-stickers">{stickers.map(text => <button type="button" key={text}
            disabled={body.trimEnd().length + text.length + 1 > 600} onClick={() => suggest(text)}><Stamp text={text} /></button>)}</div>
        </>}
        {query !== null && <>
          <input type="search" aria-label="Find a mix" placeholder="Artist, track, mix or genre" value={query} onChange={event => setQuery(event.target.value)} />
          {matches.map(({ record, track }) => <button className="room-result" key={record.slug} type="button"
            onClick={() => attach({ slug: record.slug, seconds: null })}>
            <Cover url={record.artwork} /><span>{record.title}<small>{track?.title ?? record.artist}</small></span>
          </button>)}
          {!matches.length && <p>No matches. Try another artist or genre.</p>}
        </>}
      </section>}

      {status && <p className="room-notice" role="status">{status}</p>}
      <form className="room-compose" onSubmit={submit}>
        {error && <p className="room-notice" role="alert">{error}</p>}
        {reply && <div className="room-chip"><SiteIcon name="corner-left-up" size={15} /><span>{reply.name} · {reply.body}</span>
          <button type="button" aria-label="Remove reply" disabled={sending} onClick={() => setReply(null)}><SiteIcon name="close" size={16} /></button></div>}
        {mix && <div className="room-chip"><SiteIcon name="disc" size={16} /><span>{attached?.title ?? mix.slug}</span>
          {mix.seconds !== null && <button type="button" disabled={sending} aria-label="Remove timestamp" onClick={() => setMix({ ...mix, seconds: null })}>{formatTime(mix.seconds)} <SiteIcon name="close" className="lowkal-icon--inline" /></button>}
          <button type="button" aria-label="Remove mix" disabled={sending} onClick={() => setMix(null)}><SiteIcon name="close" size={16} /></button></div>}
        <div className="room-entry">
          <textarea ref={input} rows={1} readOnly={sending} aria-label="Message" placeholder="Say something…" maxLength={600} value={body}
            onFocus={() => { setQuery(null); setTray(null); }}
            onChange={event => { setBody(event.target.value); setError(""); }}
            onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }}
            onPaste={event => {
              const slug = mixFromLink(event.clipboardData.getData("text"), location.origin);
              if (!sending && slug && getRecord(slug)) { event.preventDefault(); attach({ slug, seconds: null }); }
            }} />
          <button type="submit" aria-label={cooldown ? "Send in " + cooldown + " seconds" : "Send message"} disabled={!body.trim() || sending || !!cooldown || drawer}>
            {sending ? "…" : cooldown ? cooldown : <SiteIcon name="arrow-up" size={22} />}
          </button>
        </div>
        <div className="room-tools">
          <button ref={toolsButton} type="button" disabled={sending} aria-expanded={searching} onClick={() => { setTray(null); setQuery(searching ? null : ""); }}><SiteIcon name="search" size={16} /> Add mix</button>
          <button type="button" disabled={sending} aria-expanded={tray === "stickers"} onClick={() => { setQuery(null); setTray(tray === "stickers" ? null : "stickers"); }}><SiteIcon name="smile" size={16} /> Stickers</button>
          {body.length > 520 ? <small>{body.length}/600</small> : <button type="button" disabled={sending} onClick={() => suggest("ID?")}>Track ID?</button>}
        </div>
      </form>
    </dialog>
  );
}
