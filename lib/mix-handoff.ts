import type { SoundRecord } from "./content";
import { createShuffleOrder } from "./audio-playback.ts";
import { normalizeMixText } from "./mix-search.ts";

// Relative bass, mid and high energy, then the level in dB.
export type MixEdge = [number, number, number, number];
export type MixProfiles = Record<string, { intro: MixEdge; outro: MixEdge }>;
declare const __LOWKAL_MIX_PROFILES__: MixProfiles;
const builtProfiles = typeof __LOWKAL_MIX_PROFILES__ === "undefined" ? {} : __LOWKAL_MIX_PROFILES__;

export function profileKey(url: string, offset = 0) {
  // A new master or a new entry point invalidates the measurement.
  return JSON.stringify([url, offset]);
}

function credits(tracks: SoundRecord["tracks"]) {
  return new Set(tracks.map(track => normalizeMixText(track.artist ?? ""))
    .filter(name => name && !/^(unknown( artist)?|id|various artists|va|tba|unreleased)$/.test(name)));
}

function describe(record: SoundRecord, profiles: MixProfiles) {
  const { playback, tracks = [], genres = [], artistSlugs = [] } = record;
  const url = playback?.provider === "cloudflare" ? playback.url : undefined;
  return {
    slug: record.slug,
    source: playback?.provider === "youtube" ? playback.videoId : url,
    artist: normalizeMixText(record.artist),
    selectors: new Set(artistSlugs),
    genres: new Set(genres.map(normalizeMixText).filter(tag => tag && tag !== "multi genre")),
    opening: credits(tracks.slice(0, 3)),
    closing: credits(tracks.slice(-3)),
    sound: url ? profiles[profileKey(url, record.startOffset)] : undefined,
  };
}

function overlaps(left: Set<string>, right: Set<string>) {
  for (const value of left) if (right.has(value)) return true;
  return false;
}

type Mix = ReturnType<typeof describe>;

function affinity(from: Mix, to: Mix) {
  // Prefer a change of DJ. An artist in a B2B counts as the same DJ.
  if (from.source && from.source === to.source) return -24;
  const sameArtist = from.artist === to.artist || overlaps(from.selectors, to.selectors);
  let score = sameArtist ? -12 : 0;
  if (from.closing.has(to.artist)) score += 3;
  if (overlaps(from.closing, to.opening)) score += 2;
  if (overlaps(from.genres, to.genres)) score += 1;
  const end = from.sound?.outro;
  const start = to.sound?.intro;
  if (end && start) {
    // Total variation of band shares is 0..1. Keep missing data neutral.
    const distance = (Math.abs(end[0] - start[0]) + Math.abs(end[1] - start[1]) + Math.abs(end[2] - start[2])) / 2;
    const levelJump = Math.min(1, Math.abs(end[3] - start[3]) / 12);
    score += 1.5 - 3 * distance - levelJump;
  }
  return score;
}

export function createHandoffOrder(records: SoundRecord[], currentSlug: string, profiles = builtProfiles, random = Math.random) {
  const mixes = new Map(records.map(record => [record.slug, describe(record, profiles)]));
  const pool = createShuffleOrder([...mixes.keys()], currentSlug, random);
  if (!mixes.has(currentSlug)) return pool;
  const order = [pool.shift()!];
  while (pool.length) {
    const from = mixes.get(order[order.length - 1])!;
    let best = -Infinity;
    let pick = 0;
    for (let i = 0; i < pool.length; i++) {
      const score = affinity(from, mixes.get(pool[i])!) + random() * 0.75;
      if (score > best) { best = score; pick = i; }
    }
    order.push(pool.splice(pick, 1)[0]);
  }
  return order;
}
