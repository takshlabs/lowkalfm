"use client";

import { SaveMix } from "./Crate";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatTime, SoundRecord } from "@/lib/content";
import { sortMixesForPlacement } from "@/lib/listen-order";
import { sitePath } from "@/lib/site-path";
import { ArchiveSearch } from "./ArchiveSearch";
import { sanityImageUrl } from "@/lib/sanity";
import { ArchiveAtmosphere } from "./ArchiveAtmosphere";
import { MixShareButton } from "./MixShareButton";
import { useAudioControls } from "./AudioProvider";
import { useListenContent } from "./ListenContentProvider";

type ArchiveGroup = {
  id: string;
  number: string;
  label: string;
  shortLabel: string;
  description: string;
  includes: (record: SoundRecord) => boolean;
};

const archiveGroups: ArchiveGroup[] = [
  {
    id: "scene-programmes",
    number: "01",
    label: "Lowkal scene programmes",
    shortLabel: "Programmes",
    description: "Complete programme recordings and sets kept together from each Lowkal gathering.",
    includes: (record) => record.archiveSection === "scene-programmes"
  },
  {
    id: "volumes-residents",
    number: "02",
    label: "Lowkal FM resident volumes",
    shortLabel: "Residents",
    description: "Recurring Lowkal voices and the selections that shape the station over time.",
    includes: (record) => record.archiveSection === "volumes-residents"
  },
  {
    id: "volumes-guests",
    number: "03",
    label: "Lowkal FM guest volumes",
    shortLabel: "Guests",
    description: "One-off contributions from artists who pass through the room and leave a record behind.",
    includes: (record) => record.archiveSection === "volumes-guests"
  }
];

function getGroup(record: SoundRecord) {
  return archiveGroups.find((group) => group.includes(record)) ?? archiveGroups[0];
}

function mixPath(slug: string) {
  return sitePath(`/listen/archive/${encodeURIComponent(slug)}`);
}

function LoadedSoundroomCatalog({ initialMixSlug, autoplay = false }: { initialMixSlug?: string; autoplay?: boolean } = {}) {
  const { records } = useListenContent();
  const archiveRecords = useMemo(() => sortMixesForPlacement(records.filter(record => record.showInArchive), "archiveOrder"), [records]);
  const searchParams = useSearchParams();
  const requestedSlug = initialMixSlug ?? searchParams.get("mix");
  const [selectedSlug, setSelectedSlug] = useState<string | null>(() => requestedSlug);
  const playedLink = useRef<string | null>(null);
  const recordRefs = useRef(new Map<string, HTMLButtonElement>());
  const { activeRecord, isPlaying, isLoading, error, retryPlayback, playRecord, togglePlayback } = useAudioControls();
  const selectedIndex = Math.max(0, archiveRecords.findIndex((record) => record.slug === (selectedSlug ?? activeRecord.slug)));
  const selected = archiveRecords[selectedIndex] ?? archiveRecords[0];
  const group = getGroup(selected);
  const selectedIsActive = activeRecord.slug === selected.slug;
  const playable = Boolean(selected.playback);
  const playLabel = !playable ? "Unavailable" : selectedIsActive && error ? "Retry playback" : selectedIsActive && isLoading ? "Cancel loading" : selectedIsActive && isPlaying ? "Pause" : "Play record";

  useEffect(() => {
    recordRefs.current.get(selected.slug)?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      block: "nearest",
      inline: "center"
    });
  }, [selected.slug]);

  useEffect(() => {
    if (!autoplay || !initialMixSlug || selected.slug !== initialMixSlug || !selected.playback) return;
    if (playedLink.current === initialMixSlug) return;
    playedLink.current = initialMixSlug;
    playRecord(selected.slug, true);
  }, [autoplay, initialMixSlug, playRecord, selected.playback, selected.slug]);

  const selectRecord = (slug: string) => {
    setSelectedSlug(slug);
    if (typeof window !== "undefined") window.history.replaceState(window.history.state, "", mixPath(slug));
  };

  const move = (direction: -1 | 1) => {
    const nextIndex = (selectedIndex + direction + archiveRecords.length) % archiveRecords.length;
    selectRecord(archiveRecords[nextIndex].slug);
  };

  const handlePlay = () => {
    if (!playable) return;
    if (selectedIsActive && error) retryPlayback();
    else if (selectedIsActive) togglePlayback();
    else playRecord(selected.slug);
  };

  return (
    <section
      className="archive-room"
      id="archive"
      aria-labelledby="archive-title"
    >
      <header className="archive-room-heading">
        <div className="archive-room-title">
          <span className="archive-corner archive-corner--tl" aria-hidden="true" />
          <p className="section-kicker">Lowkal listening archive</p>
          <h1 id="archive-title">Archive<br />room</h1>
          <p className="archive-room-index">AR — {String(archiveRecords.length).padStart(2, "0")}</p>
        </div>

        <div className="archive-browser">
          <nav className="archive-group-index" aria-label="Archive catalogues">
            {archiveGroups.map((item) => {
              const count = archiveRecords.filter(item.includes).length;
              const isActive = item.id === group.id;
              return (
                <button
                  type="button"
                  aria-pressed={isActive}
                  disabled={count === 0}
                  key={item.id}
                  onClick={() => {
                    const firstRecord = archiveRecords.find(item.includes);
                    if (firstRecord) selectRecord(firstRecord.slug);
                  }}
                >
                  <span className="archive-nav-mark" aria-hidden="true" />
                  <span>{item.shortLabel}</span>
                  <small>[{count}]</small>
                </button>
              );
            })}
          </nav>
          <ArchiveSearch records={archiveRecords} onSelect={slug => {
            selectRecord(slug);
            recordRefs.current.get(slug)?.focus();
          }} />
        </div>
      </header>

      <div className="archive-stage">
        <Image className="archive-art-field" src={sitePath("/art/signal-bloom-pattern.jpg")} alt="" fill sizes="100vw" />
        <ArchiveAtmosphere />
        <div className="archive-track" aria-label="Lowkal records">
          {archiveRecords.map((record, index) => {
            const isSelected = record.slug === selected.slug;
            return (
              <button
                type="button"
                className={`archive-record${isSelected ? " is-selected" : ""}`}
                aria-label={`Select ${record.series} by ${record.artist}${record.slug === activeRecord.slug ? " — current record" : ""}`}
                aria-current={record.slug === activeRecord.slug ? "true" : undefined}
                aria-pressed={isSelected}
                key={record.slug}
                ref={(element) => {
                  if (element) recordRefs.current.set(record.slug, element);
                  else recordRefs.current.delete(record.slug);
                }}
                onClick={() => selectRecord(record.slug)}
                onKeyDown={(event) => {
                  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                  event.preventDefault();
                  const next = event.key === "Home" ? 0 : event.key === "End" ? archiveRecords.length - 1 : (index + (event.key === "ArrowLeft" ? -1 : 1) + archiveRecords.length) % archiveRecords.length;
                  selectRecord(archiveRecords[next].slug);
                  recordRefs.current.get(archiveRecords[next].slug)?.focus({ preventScroll: true });
                }}
              >
                <span className="archive-record-number">[{String(index + 1).padStart(2, "0")}]</span>
                <span className="archive-record-frame">
                  <span className="archive-record-tab">{record.title}</span>
                  <span className="archive-vinyl">
                    <span className="archive-vinyl-label">
                      <Image src={sanityImageUrl(record.artwork, 240)} alt="" fill sizes="96px" />
                    </span>
                  </span>
                </span>
                <span className="archive-record-caption">
                  <strong>{record.artist}</strong>
                  <small>{record.series}{record.slug === activeRecord.slug ? isLoading ? " · Loading" : isPlaying ? " · Playing" : " · Current" : ""}</small>
                </span>
              </button>
            );
          })}
        </div>

        <div className="archive-controls" aria-label="Archive controls">
          <button type="button" onClick={() => move(-1)} aria-label="Previous record"><ArrowLeft className="lowkal-icon" aria-hidden="true" /></button>
          <span>{String(selectedIndex + 1).padStart(2, "0")} / {String(archiveRecords.length).padStart(2, "0")}</span>
          <button type="button" onClick={() => move(1)} aria-label="Next record"><ArrowRight className="lowkal-icon" aria-hidden="true" /></button>
        </div>
      </div>

      <footer className="archive-desk" aria-live="polite">
        <div className="archive-desk-group">
          <span><i aria-hidden="true" /> Catalogue {group.number}</span>
          <p>{group.description}</p>
          {!selectedIsActive && archiveRecords.some(record => record.slug === activeRecord.slug) ? <button type="button" className="archive-return" onClick={() => {
            setSelectedSlug(null);
            if (typeof window !== "undefined") window.history.replaceState(window.history.state, "", sitePath("/listen/archive"));
          }}>Return to current record</button> : null}
          <p className="archive-playback-note">{selectedIsActive ? error ?? (isLoading ? "Loading audio…" : isPlaying ? "Playing across Lowkal" : "Current record · paused") : "Browse freely. Your current record stays in the mini-player."}</p>
        </div>

        <div className="archive-selection">
          <div className="archive-selection-index">
            <span>[{String(selectedIndex + 1).padStart(2, "0")}]</span>
            <span>{selected.format === "weekly" ? "FM volume" : "Scene programme"}</span>
          </div>
          <div className="archive-selection-title">
            <h2>{selected.artist}</h2>
            <p>{selected.series} — {selected.title}</p>
          </div>
          <div className="archive-selection-meta">
            <span>{selected.date}</span>
            <span>{selected.genres.join(" / ")}</span>
            <span>{formatTime(selected.duration)}</span>
          </div>
          <div className="archive-actions">
            <button type="button" className="archive-play" onClick={handlePlay} disabled={!playable} aria-label={`${playLabel} — ${selected.title}`}>
              {selectedIsActive && (isPlaying || isLoading) ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
              <span>{playLabel}</span>
            </button>
            <SaveMix key={selected.slug} record={selected} />
            <MixShareButton slug={selected.slug} title={selected.title} variant="archive" />
          </div>
        </div>
      </footer>
    </section>
  );
}

export function SoundroomCatalog(props: { initialMixSlug?: string; autoplay?: boolean } = {}) {
  const { records, isLoading, error, refresh } = useListenContent();
  if (isLoading) return <p role="status">Loading records…</p>;
  if (error && !records.length) return <div role="alert"><p>{error}</p><button type="button" onClick={refresh}>Try again</button></div>;
  const listed = records.filter((record) => record.showInArchive);
  if (!listed.length) return <p>No records are available.</p>;
  if (props.initialMixSlug && !listed.some((record) => record.slug === props.initialMixSlug)) return <p>This record is not available.</p>;
  return <LoadedSoundroomCatalog {...props} />;
}
