"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Bookmark, BookmarkCheck, MessageCircle, Play, Timer, X } from "lucide-react";
import { formatTime, type SoundRecord } from "@/lib/content";
import { crateKey, crateOpenEvent, crateRecords, openCrate, readSaved, toggleSaved } from "@/lib/crate";
import { openChat } from "@/lib/chat";
import { addCue, readCues, removeCue, writeCues } from "../public/soundroom/cue-store.js";
import { useAudioControls } from "./AudioProvider";
import { useListenContent } from "./ListenContentProvider";
import { MediaFrame } from "./MediaFrame";

const changeEvent = "lowkal:crate-change";
function subscribe(update: () => void) {
  window.addEventListener(changeEvent, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(changeEvent, update);
    window.removeEventListener("storage", update);
  };
}
function snapshot() {
  try { return window.localStorage.getItem(crateKey); } catch { return null; }
}
function useSaved() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  return useMemo(() => readSaved(raw), [raw]);
}

export function SaveMix({ record }: { record: SoundRecord }) {
  const saved = useSaved().includes(record.slug);
  const [failed, setFailed] = useState(false);
  const Icon = saved ? BookmarkCheck : Bookmark;
  const label = saved ? "Remove from crate" : "Save to crate";
  return <>
    <button type="button" className="save-mix" aria-pressed={saved} aria-label={label + " · " + record.title} title={label}
      onClick={() => {
        try {
          toggleSaved(window.localStorage, record.slug);
          window.dispatchEvent(new Event(changeEvent));
          setFailed(false);
        } catch { setFailed(true); }
      }}><Icon size={19} aria-hidden="true" /></button>
    {failed && <small role="alert">Cannot save in this browser.</small>}
  </>;
}

export function CrateButton() {
  return <button type="button" className="crate-button" aria-label="My crate" title="My crate" aria-haspopup="dialog" onClick={openCrate}>
    <Bookmark size={17} aria-hidden="true" /><span>My crate</span>
  </button>;
}

export function Crate() {
  const panel = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => {
      setOpen(true);
      panel.current?.showModal();
    };
    window.addEventListener(crateOpenEvent, show);
    return () => window.removeEventListener(crateOpenEvent, show);
  }, []);
  return <dialog className="crate" ref={panel} aria-labelledby="crate-title" onClose={() => setOpen(false)}>
    <header>
      <div><h2 id="crate-title">My crate</h2><p>Mixes and cue points saved in this browser</p></div>
      <button type="button" aria-label="Close crate" onClick={() => panel.current?.close()}><X /></button>
    </header>
    {open && <CrateContents close={() => panel.current?.close()} />}
  </dialog>;
}

type Cue = { id: string; label: string; time: number };
function loadCues(slug: string): Cue[] {
  try { return readCues(window.localStorage, slug); } catch { return []; }
}

function CrateContents({ close }: { close: () => void }) {
  const { activeRecord, isReady, duration, getCurrentTime, playRecord } = useAudioControls();
  const { records, isLoading, error, refresh } = useListenContent();
  const saved = useSaved();
  const { visible, mixes } = useMemo(() => crateRecords(records, saved), [records, saved]);
  const [cueData, setCueData] = useState(() => new Map(visible.map(record => [record.slug, loadCues(record.slug)])));
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"Mixes" | "Cues">("Mixes");
  const cues = visible.flatMap(record => (cueData.get(record.slug) ?? loadCues(record.slug)).map(cue => ({ record, cue })));
  const items: { record: SoundRecord; cue?: Cue }[] = tab === "Mixes" ? mixes.map(record => ({ record })) : cues;
  useEffect(() => {
    const update = (event: StorageEvent) => {
      if (!event.key || event.key.startsWith("lowkal.soundroom.cues.v1.")) {
        setCueData(new Map(visible.map(record => [record.slug, loadCues(record.slug)])));
      }
    };
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, [visible]);

  function changeCue(record: SoundRecord, remove?: Cue) {
    try {
      const previous = loadCues(record.slug);
      const time = Math.min(getCurrentTime(), duration);
      const next = remove ? removeCue(previous, remove.id) : addCue(previous, time, crypto.randomUUID());
      if (next === previous) {
        setNotice(previous.length >= 32 ? "This mix has 32 cues. Remove one to save another." : "A cue already exists here.");
        return;
      }
      if (!writeCues(window.localStorage, record.slug, next)) throw new Error();
      setCueData(data => new Map(data).set(record.slug, next));
      setNotice(remove ? "Cue removed." : "Saved at " + formatTime(time) + ".");
      setTab("Cues");
    } catch { setNotice("Cannot save cues in this browser."); }
  }
  return <>
    {activeRecord.slug && <div className="crate-current">
      <div><small>In the player</small><strong>{activeRecord.artist} · {activeRecord.title}</strong></div>
      <SaveMix key={activeRecord.slug} record={activeRecord} />
      <button type="button" className="cue-add" disabled={!isReady || !(duration > 0)} onClick={() => changeCue(activeRecord)}>
        <Timer size={16} aria-hidden="true" />Save cue
      </button>
    </div>}
    <div className="crate-tabs">
      {(["Mixes", "Cues"] as const).map(name => <button type="button" key={name} aria-pressed={tab === name}
        onClick={() => { setTab(name); setNotice(""); }}>{name} ({name === "Mixes" ? mixes.length : cues.length})</button>)}
    </div>
    <p role="status">{notice}</p>
    <div className="crate-list" key={tab}>
      {isLoading ? <p>Loading mixes…</p> : error && !records.length ? <p>{error} <button type="button" onClick={refresh}>Try again</button></p>
        : !items.length && <p>{tab === "Mixes" ? "Use the bookmark on a mix to keep it here." : "Play a mix and select Save cue to keep that moment. Your Soundroom cues also appear here."}</p>}
      {items.map(({ record, cue }) => {
        const label = record.title + (cue ? " at " + formatTime(cue.time) : "");
        return <div className="crate-row" key={JSON.stringify([record.slug, cue?.id])}>
          <button type="button" className="crate-play" disabled={!record.playback || !!(cue && record.duration > 0 && cue.time > record.duration)}
            aria-label={"Play " + label + " by " + record.artist} onClick={() => {
              playRecord(record.slug, true, cue?.time);
              close();
            }}>
            <MediaFrame variant="record" src={record.artwork} alt="" width={56} height={48} sourceWidth={160} />
            <span><strong>{record.artist}</strong>{record.title}
              {cue && <b>{formatTime(cue.time)} {cue.label}</b>}
            </span>
            <Play size={17} fill="currentColor" aria-hidden="true" />
          </button>
          <button type="button" aria-label={"Discuss " + label} title="Discuss in chat" onClick={() => {
            close();
            openChat({ slug: record.slug, seconds: cue ? Math.floor(cue.time) : null });
          }}><MessageCircle size={18} /></button>
          {cue ? <button type="button" aria-label={"Remove cue for " + label} onClick={() => changeCue(record, cue)}><X size={17} /></button>
            : <SaveMix record={record} />}
        </div>;
      })}
    </div>
  </>;
}
