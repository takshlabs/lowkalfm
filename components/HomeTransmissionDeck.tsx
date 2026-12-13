"use client";

import { useMemo } from "react";
import { ArrowUpRight, Pause, Play, RotateCcw, X } from "lucide-react";
import { HorizontalContentRail } from "@/components/HorizontalContentRail";
import { MediaFrame } from "@/components/MediaFrame";
import { SiteLink } from "@/components/SiteLink";
import { sortMixesForPlacement } from "@/lib/listen-order";
import { sitePath } from "@/lib/site-path";
import { MixListenCount } from "./MixListenCount";
import { useAudioControls } from "./AudioProvider";
import { useListenContent } from "./ListenContentProvider";

export function HomeTransmissionDeck() {
  const { activeRecord, isPlaying, isLoading, error, retryPlayback, playRecord, togglePlayback } = useAudioControls();
  const { records, isLoading: loadingRecords, error: catalogueError, refresh, getArtist } = useListenContent();
  const homeRecords = useMemo(() => sortMixesForPlacement(records.filter(record => record.showOnHome), "homeOrder"), [records]);

  const toggleRecord = (slug: string) => {
    if (activeRecord.slug === slug && error) retryPlayback();
    else if (activeRecord.slug === slug) togglePlayback();
    else playRecord(slug);
  };

  return (
    <section className="home-transmissions" aria-labelledby="home-transmissions-title">
      <div className="rinse-section-head">
        <div>
          <span>Archive</span>
          <h2 id="home-transmissions-title">Latest</h2>
        </div>
        <SiteLink href={sitePath("/listen/archive")}>All records <ArrowUpRight aria-hidden="true" size={14} /></SiteLink>
      </div>

      {loadingRecords && <p className="latest-status" role="status">Loading records…</p>}
      {catalogueError && <p className="latest-status" role="alert">{catalogueError} <button type="button" onClick={refresh}>Try again</button></p>}
      {!loadingRecords && !catalogueError && !homeRecords.length && <p className="latest-status">No records are available.</p>}

      <HorizontalContentRail className="transmission-row" ariaLabel="Latest records">
        {homeRecords.map((record, index) => {
          const active = activeRecord.slug === record.slug;
          const artist = record.artistSlugs.length === 1 ? getArtist(record.artistSlugs[0]) : undefined;
          const action = !record.playback ? "Unavailable" : active && error ? "Retry" : active && isLoading ? "Cancel loading" : active && isPlaying ? "Pause" : "Play";
          const Icon = action === "Retry" ? RotateCcw : action === "Cancel loading" ? X : action === "Pause" ? Pause : Play;

          return (
            <article className="transmission-card" key={record.slug}>
              <div className="transmission-media">
                <MediaFrame variant="editorial" frameClassName="transmission-frame" src={record.artwork} alt={`${record.series} artwork`} fill sizes="(max-width: 760px) 88vw, 31vw" priority={index === 0} />
                <button type="button" disabled={!record.playback} onClick={() => toggleRecord(record.slug)} aria-label={`${action} ${record.title} by ${record.artist}`}>
                  <Icon className="lowkal-icon" aria-hidden="true" />
                </button>
                <div className="transmission-overlay">
                  <p>{record.artist}</p>
                  <h3>{record.series}</h3>
                  <span>{record.title}</span>
                </div>
              </div>
              <div className="transmission-meta">
                {artist && <SiteLink href={sitePath(`/artists/${encodeURIComponent(artist.slug)}`)} prefetch={false} aria-label={`Open ${artist.name}’s artist profile`}>Artist <ArrowUpRight aria-hidden="true" size={13} /></SiteLink>}
                {record.showInArchive && <SiteLink href={sitePath(`/listen/archive?mix=${encodeURIComponent(record.slug)}`)} prefetch={false} aria-label={`Browse ${record.title} in the archive`}>Archive <ArrowUpRight aria-hidden="true" size={13} /></SiteLink>}
                <MixListenCount record={record} compact />
              </div>
              <div className="transmission-tags" role="list" aria-label="Genres">
                {record.genres.map((genre) => <span role="listitem" key={genre}>{genre}</span>)}
              </div>
            </article>
          );
        })}
      </HorizontalContentRail>
    </section>
  );
}
