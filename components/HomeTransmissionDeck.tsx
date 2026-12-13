"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, ChevronDown, Dices, Pause, Play, RotateCcw, X } from "lucide-react";
import { HorizontalContentRail } from "@/components/HorizontalContentRail";
import { MediaFrame } from "@/components/MediaFrame";
import { SiteLink } from "@/components/SiteLink";
import { formatTime, type SoundRecord } from "@/lib/content";
import { surpriseMix } from "@/lib/crate";
import { sortMixesForPlacement } from "@/lib/listen-order";
import { sitePath } from "@/lib/site-path";
import { SaveMix } from "./Crate";
import { MixListenCount } from "./MixListenCount";
import { useAudioControls } from "./AudioProvider";
import { useListenContent } from "./ListenContentProvider";

function BengaluruTime() {
  const [clock, setClock] = useState("");
  useEffect(() => {
    const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
    const update = () => setClock(time.format(new Date()));
    update();
    const timer = window.setInterval(update, 15000);
    return () => window.clearInterval(timer);
  }, []);
  return <div className="station-location">
    <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => <path d="M16 1V13" stroke="currentColor" strokeWidth="3.5" transform={`rotate(${30 * i} 16 16)`} key={i} />)}
    </svg>
    Bengaluru, India {clock && <span> / &nbsp;{clock} IST</span>}
  </div>;
}

function Transport({ record, lead = false }: { record: SoundRecord; lead?: boolean }) {
  const { activeRecord, isPlaying, isLoading, error, retryPlayback, playRecord, togglePlayback } = useAudioControls();
  const active = activeRecord.slug === record.slug;
  const action = !record.playback ? "Unavailable" : active && error ? "Retry" : active && isLoading ? "Cancel loading" : active && isPlaying ? "Pause" : "Play";
  const Icon = action === "Retry" ? RotateCcw : action === "Cancel loading" ? X : action === "Pause" ? Pause : Play;
  const label = lead && action === "Play" ? "Play latest" : action;
  function toggle() {
    if (!active) playRecord(record.slug);
    else if (error) retryPlayback();
    else togglePlayback();
  }
  return <button type="button" className={lead ? "station-play" : "mix-play"} disabled={!record.playback} onClick={toggle}
    aria-label={`${label} · ${record.title} by ${record.artist}`}>
    <Icon size={17} aria-hidden="true" fill={Icon === Pause || Icon === Play ? "currentColor" : "none"} />
    {lead && label}
  </button>;
}

function SessionCard({ record }: { record: SoundRecord }) {
  const { getArtist } = useListenContent();
  const { activeRecord, isPlaying } = useAudioControls();
  const artist = record.artistSlugs.length === 1 ? getArtist(record.artistSlugs[0]) : undefined;
  const playing = activeRecord.slug === record.slug && isPlaying;
  return <article className="transmission-card" data-playing={playing}>
    <div className="transmission-media">
      <MediaFrame variant="editorial" frameClassName="transmission-frame" src={record.artwork} alt={`${record.series} artwork`} fill sizes="(max-width: 760px) 80vw, 31vw" sourceWidth={960} />
      <Transport record={record} />
      {record.duration > 0 && <small className="mix-duration">{formatTime(record.duration)}</small>}
    </div>
    <div className="mix-credit">
      <div>
        <small>{playing ? "Playing · " : ""}{record.series}</small>
        <h3>{artist ? <SiteLink href={sitePath(`/artists/${encodeURIComponent(artist.slug)}`)} prefetch={false}>{record.artist}</SiteLink> : record.artist}</h3>
        <p>{record.title}</p>
      </div>
      <SaveMix record={record} />
    </div>
    <div className="transmission-tags" role="list" aria-label="Genres">
      {record.genres.map(genre => <span role="listitem" key={genre}>{genre}</span>)}
    </div>
    <div className="transmission-meta">
      {record.showInArchive && <SiteLink href={sitePath(`/listen/archive?mix=${encodeURIComponent(record.slug)}`)} prefetch={false} aria-label={`Browse ${record.title} in the archive`}>Archive <ArrowUpRight aria-hidden="true" size={13} /></SiteLink>}
      <MixListenCount record={record} compact />
    </div>
  </article>;
}

export function HomeTransmissionDeck() {
  const { records, isLoading, error, refresh } = useListenContent();
  const { activeRecord, playRecord } = useAudioControls();
  const homeRecords = useMemo(() => sortMixesForPlacement(records.filter(record => record.showOnHome), "homeOrder"), [records]);
  const genres = useMemo(() => [...new Set(homeRecords.flatMap(record => record.genres).filter(Boolean))].sort(), [homeRecords]);
  const [selection, setSelection] = useState("");
  const genre = genres.includes(selection) ? selection : "";
  const filtered = genre ? homeRecords.filter(record => record.genres.includes(genre)) : homeRecords;
  const latest = homeRecords.find(record => record.playback);
  const canRoll = filtered.some(record => record.playback && record.slug !== activeRecord.slug);
  function surprise() {
    const pick = surpriseMix(filtered, activeRecord.slug);
    if (pick) playRecord(pick.slug);
  }

  return <>
    <section className="station-stage" aria-labelledby="station-title">
      <MediaFrame variant="hero" frameClassName="station-flower" src={sitePath("/art/ember-bloom.jpg")} alt="" fill sizes="100vw" priority />
      <div className="station-copy">
        <BengaluruTime />
        <h1 id="station-title" aria-label="The city has a frequency.">The city has<br />a frequency<span>.</span></h1>
        <p>Multi-genre. Low-end focused.</p>
        <div className="station-actions">
          {latest ? <Transport record={latest} lead /> : isLoading && <button type="button" className="station-play" disabled>Loading…</button>}
          <SiteLink href={sitePath("/listen")}>Enter Soundroom <ArrowUpRight size={18} aria-hidden="true" /></SiteLink>
        </div>
        <div className="station-credit">{latest && <>{latest.artist} <span>/</span> {latest.title}</>}</div>
      </div>
    </section>

    <section className="home-transmissions" aria-labelledby="home-transmissions-title">
      <div className="mix-heading">
        <h2 id="home-transmissions-title">Latest mixes</h2>
        <SiteLink href={sitePath("/listen/archive")}>Full archive <ArrowUpRight aria-hidden="true" size={16} /></SiteLink>
        {homeRecords.length > 0 && <div className="mix-filters">
          {!!genres.length && <label>
            <select aria-label="Filter mixes by genre" value={genre} onChange={event => setSelection(event.target.value)}>
              <option value="">All genres</option>
              {genres.map(name => <option key={name}>{name}</option>)}
            </select>
            <ChevronDown aria-hidden="true" size={15} />
          </label>}
          {homeRecords.length > 1 && <button type="button" disabled={!canRoll} onClick={surprise}><Dices size={18} aria-hidden="true" /> Surprise me</button>}
        </div>}
      </div>
      {isLoading && <p className="latest-status" role="status">Loading records…</p>}
      {error && <p className="latest-status" role="alert">{error} <button type="button" onClick={refresh}>Try again</button></p>}
      {!isLoading && !error && !homeRecords.length && <p className="latest-status">No records are available.</p>}
      <span role="status" className="sr-only">{genre || "All genres"} · {filtered.length} mixes</span>
      <div key={genre}>
        <HorizontalContentRail className="transmission-row" ariaLabel="Latest records">
          {filtered.map(record => <SessionCard key={record.slug} record={record} />)}
        </HorizontalContentRail>
      </div>
    </section>
  </>;
}
