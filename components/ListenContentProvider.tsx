"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { track } from "@vercel/analytics";
import { getMixStartOffset, getYouTubeVideoUrl, resolveMixPlayback, resolveMixWaveform } from "@/lib/audio-source";
import { artistProfiles, livePrograms, soundRecords, type ArchiveSection, type ArtistProfile, type LiveProgram, type SoundFormat, type SoundRecord } from "@/lib/content";
import { sortMixesByLatest } from "@/lib/listen-order";
import { isSanityConfigured, listenContentQuery, sanityFetch, sanityImageUrl } from "@/lib/sanity";

type SanityArtist = ArtistProfile;
type SanityMix = {
  slug: string;
  format: "volume" | "liveSet" | "fullSession";
  series: string;
  title: string;
  artistDisplayName?: string;
  artists?: Array<{ name: string; slug: string }>;
  releaseDate: string;
  duration?: number;
  listenCount?: number;
  audioDeliveryUrl?: string;
  audioPeaksUrl?: string;
  audioStartOffset?: number;
  youtubeUrl?: string;
  youtubeVideoUrl?: string;
  artwork?: string;
  genres?: string[];
  description?: string;
  shaderMoodPrompt?: string;
  featured?: boolean;
  playerOrder?: number;
  soundroomOrder?: number;
  archiveOrder?: number;
  homeOrder?: number;
  showInPlayer?: boolean;
  showInSoundroom?: boolean;
  showInArchive?: boolean;
  showOnHome?: boolean;
  archiveSection?: ArchiveSection;
  tracks?: SoundRecord["tracks"];
  programmeSlug?: string;
};

type SanityProgramme = Omit<LiveProgram, "featuredSetSlug" | "setSlugs" | "date"> & {
  dateISO: string;
  featuredSetSlug?: string;
  setSlugs?: string[];
};

type SanityListenContent = { mixes?: SanityMix[]; programmes?: SanityProgramme[]; artists?: SanityArtist[] };

type ListenContentValue = {
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
  records: SoundRecord[];
  programmes: LiveProgram[];
  artists: ArtistProfile[];
  getRecord: (slug: string) => SoundRecord | undefined;
  getArtist: (slug: string) => ArtistProfile | undefined;
  listenCounts: Record<string, number>;
  watchCount: (slug: string) => () => void;
  beginListen: (record: SoundRecord) => Promise<string | null>;
  recordListen: (record: SoundRecord, ticket: string) => void;
};

const useLocalCatalogue = !isSanityConfigured && process.env.NODE_ENV !== "production";

const ListenContentContext = createContext<ListenContentValue | null>(null);
const LISTEN_COUNTS_URL = "https://lowkal-audio-sync.lowkal-audio-737a.workers.dev/listen-counts";
const VISITOR_KEY = "lowkal:listen-visitor:v1";

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

function formatDate(dateISO: string) {
  const date = new Date(`${dateISO}T00:00:00Z`);
  return Number.isNaN(date.valueOf()) ? dateISO : dateFormat.format(date);
}

function mapMix(mix: SanityMix): SoundRecord | null {
  if (!mix.slug || !mix.artwork) return null;
  const artistNames = mix.artists?.map((artist) => artist.name).filter(Boolean) ?? [];
  const format: SoundFormat = mix.format === "volume" ? "weekly" : "live-set";
  // Older published records can contain only the video-link field. Treat it as
  // the YouTube source only when no dedicated audio source is present.
  const youtubeSourceUrl = mix.youtubeUrl ?? mix.youtubeVideoUrl;
  const playback = resolveMixPlayback({ deliveryUrl: mix.audioDeliveryUrl, youtubeUrl: youtubeSourceUrl });
  return {
    slug: mix.slug,
    format,
    series: mix.series,
    title: mix.title,
    artist: mix.artistDisplayName || artistNames.join(" · ") || "Lowkal",
    artistSlugs: mix.artists?.map((artist) => artist.slug).filter(Boolean) ?? [],
    date: formatDate(mix.releaseDate),
    dateISO: mix.releaseDate,
    duration: mix.duration ?? 0,
    listenCount: mix.listenCount,
    startOffset: getMixStartOffset(mix.audioStartOffset),
    playback,
    waveformPeaksUrl: resolveMixWaveform(mix.audioDeliveryUrl, mix.audioPeaksUrl),
    youtubeVideoUrl: getYouTubeVideoUrl(mix.youtubeVideoUrl ?? mix.youtubeUrl),
    artwork: sanityImageUrl(mix.artwork),
    genres: mix.genres ?? [],
    description: mix.description ?? "",
    shaderMoodPrompt: mix.shaderMoodPrompt?.trim() || undefined,
    featured: Boolean(mix.featured),
    programSlug: mix.programmeSlug,
    archiveSection: mix.archiveSection ?? "volumes-guests",
    playerOrder: mix.playerOrder,
    soundroomOrder: mix.soundroomOrder,
    archiveOrder: mix.archiveOrder,
    homeOrder: mix.homeOrder,
    showInPlayer: mix.showInPlayer !== false,
    showInSoundroom: mix.showInSoundroom !== false,
    showInArchive: mix.showInArchive !== false,
    showOnHome: mix.showOnHome !== false,
    tracks: mix.tracks ?? []
  };
}

export function ListenContentProvider({ children }: { children: React.ReactNode }) {
  const [content, setContent] = useState<SanityListenContent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => setRefreshKey((value) => value + 1), []);
  const [listenCounts, setListenCounts] = useState<Record<string, number>>({});
  const countedMixesRef = useRef(new Set<string>());

  useEffect(() => {
    if (!isSanityConfigured) return;
    let active = true;
    // Remove snapshots from older releases. Never render a saved CMS catalogue.
    try { window.sessionStorage.removeItem("lowkal:listen-content:v1"); } catch { /* Storage is optional. */ }
    const controller = new AbortController();
    sanityFetch<SanityListenContent>(listenContentQuery, { signal: controller.signal })
      .then((result) => {
        if (!active) return;
        setContent((previous) => JSON.stringify(previous) === JSON.stringify(result) ? previous : result);
        setError(null);
      })
      .catch(() => { if (active) setError("Cannot load the records. Try again."); });
    return () => { active = false; controller.abort(); };
  }, [refreshKey]);

  // The catalogue already contains saved totals. Refresh only counters in view.
  const nextCheck = useRef(new Map<string, number>());
  const mergeCount = useCallback((slug: string, total: number) => {
    if (!Number.isSafeInteger(total) || total < 0) return;
    setListenCounts(current => (current[slug] ?? -1) >= total ? current : { ...current, [slug]: total });
  }, []);

  const refreshCount = useCallback(async (slug: string) => {
    if (!isSanityConfigured || !slug || document.visibilityState !== "visible") return;
    const now = Date.now();
    if ((nextCheck.current.get(slug) ?? 0) > now) return;
    nextCheck.current.set(slug, now + 300_000);
    try {
      const response = await fetch(`${LISTEN_COUNTS_URL}?mix=${encodeURIComponent(slug)}`, { signal: AbortSignal.timeout(12_000) });
      if (!response.ok) throw new Error("Count unavailable");
      const result = await response.json() as { total: number };
      mergeCount(slug, result.total);
    } catch {
      // Leave the saved total in place and allow an earlier retry.
      nextCheck.current.set(slug, Date.now() + 30_000);
    }
  }, [mergeCount]);

  const visibleCounts = useRef(new Map<string, number>());
  const watchCount = useCallback((slug: string) => {
    const visible = visibleCounts.current;
    visible.set(slug, (visible.get(slug) ?? 0) + 1);
    void refreshCount(slug);
    return () => {
      const remaining = (visible.get(slug) ?? 1) - 1;
      if (remaining) visible.set(slug, remaining);
      else visible.delete(slug);
    };
  }, [refreshCount]);

  useEffect(() => {
    function update() {
      if (document.visibilityState !== "visible") return;
      refresh();
      visibleCounts.current.forEach((_, slug) => { void refreshCount(slug); });
    }
    document.addEventListener("visibilitychange", update);
    const timer = window.setInterval(update, 300_000);
    return () => { document.removeEventListener("visibilitychange", update); window.clearInterval(timer); };
  }, [refresh, refreshCount]);

  const beginListen = useCallback(async (record: SoundRecord) => {
    if (record.playback?.provider !== "cloudflare" || countedMixesRef.current.has(`${record.slug}:${Math.floor(Date.now() / 86_400_000)}`)) return null;
    let visitorToken: string | null = null;
    try { visitorToken = window.localStorage.getItem(VISITOR_KEY); } catch { /* Storage is optional. */ }
    try {
      const response = await fetch(LISTEN_COUNTS_URL, { method: "POST", signal: AbortSignal.timeout(15_000), headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "start", mix: record.slug, visitorToken }) });
      if (!response.ok) return null;
      const result = await response.json() as { visitorToken: string; ticket: string };
      try { window.localStorage.setItem(VISITOR_KEY, result.visitorToken); } catch { /* Storage is optional. */ }
      return result.ticket;
    } catch { return null; }
  }, []);

  const recordListen = useCallback((record: SoundRecord, ticket: string) => {
    if (record.playback?.provider !== "cloudflare") return;
    const listenKey = `${record.slug}:${Math.floor(Date.now() / 86_400_000)}`;
    if (countedMixesRef.current.has(listenKey)) return;
    countedMixesRef.current.add(listenKey);
    fetch(LISTEN_COUNTS_URL, { method: "POST", signal: AbortSignal.timeout(15_000), headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "listen", mix: record.slug, ticket }) })
      .then((response) => { if (!response.ok) throw new Error("Listen was not saved"); return response.json() as Promise<{ total: number }>; })
      .then(result => {
        mergeCount(record.slug, result.total);
        track("mix_listen", { mix: record.slug, series: record.series });
      })
      .catch(() => { countedMixesRef.current.delete(listenKey); });
  }, [mergeCount]);

  const catalogue = useMemo(() => {
    const fetchedRecords = content?.mixes?.map(mapMix).filter((record): record is SoundRecord => Boolean(record)) ?? [];
    const records = sortMixesByLatest(content ? fetchedRecords : useLocalCatalogue ? soundRecords : []);
    const programmes = content
      ? (content.programmes ?? []).map((programme) => ({
          slug: programme.slug,
          number: programme.number,
          name: programme.name,
          label: programme.label,
          date: formatDate(programme.dateISO),
          featuredSetSlug: programme.featuredSetSlug ?? programme.setSlugs?.[0] ?? "",
          setSlugs: programme.setSlugs ?? [],
          description: programme.description
        }))
      : useLocalCatalogue ? livePrograms : [];
    const artists = content ? (content.artists ?? []).map((artist) => ({
      ...artist,
      bio: artist.bio ?? [],
      genres: artist.genres ?? [],
      links: artist.links ?? [],
      externalMixes: artist.externalMixes ?? [],
      productions: artist.productions ?? [],
      fieldNotes: (artist.fieldNotes ?? []).map((note) => ({ ...note, tags: note.tags ?? [] }))
    })) : useLocalCatalogue ? artistProfiles : [];
    const recordsBySlug = new Map(records.map(record => [record.slug, record]));
    const artistsBySlug = new Map(artists.map(artist => [artist.slug, artist]));
    return {
      records,
      programmes,
      artists,
      getRecord: (slug: string) => recordsBySlug.get(slug),
      getArtist: (slug: string) => artistsBySlug.get(slug),
    };
  }, [content]);

  const value = useMemo<ListenContentValue>(() => ({ ...catalogue, listenCounts, watchCount, beginListen, recordListen, isLoading: isSanityConfigured && !content && !error, error, refresh }), [catalogue, listenCounts, watchCount, beginListen, recordListen, content, error, refresh]);

  return <ListenContentContext.Provider value={value}>{children}</ListenContentContext.Provider>;
}

export function useListenContent() {
  const context = useContext(ListenContentContext);
  if (!context) throw new Error("useListenContent must be used inside ListenContentProvider");
  return context;
}
