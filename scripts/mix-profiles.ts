import { getMixStartOffset, resolveMixWaveform } from "../lib/audio-source.ts";
import { profileKey, type MixEdge, type MixProfiles } from "../lib/mix-handoff.ts";
import { isSanityConfigured, sanityFetch } from "../lib/sanity.ts";
import { parseWaveformData } from "../lib/waveform-renderer.ts";

type Master = { url: string; offset?: number };
const query = `*[_type == "mix" && published == true && parked != true &&
  showInPlayer != false && defined(audio.deliveryUrl)] | order(releaseDate desc)[0...250]{
    "url": audio.deliveryUrl, "offset": audio.startOffset
  }`;

export function measureEdges(payload: unknown, offset: number) {
  const { bands } = parseWaveformData(payload);
  const duration = (payload as { duration: number }).duration;
  if (!bands || !Number.isFinite(duration) || duration <= offset) return;
  const n = bands.bass.length;
  const first = Math.ceil(offset * n / duration);
  const width = Math.min(Math.ceil(45 * n / duration), Math.floor((n - first) / 2));

  const measure = (start: number): MixEdge | undefined => {
    const energy = [0, 0, 0];
    let count = 0;
    for (let i = start; i < start + width; i++) {
      const power = [bands.bass[i] ** 2, bands.mids[i] ** 2, bands.highs[i] ** 2];
      if (power[0] + power[1] + power[2] < 1e-5) continue; // Ignore silence below -50 dB.
      for (let j = 0; j < 3; j++) energy[j] += power[j];
      count++;
    }
    if (count < 2) return;
    const total = energy[0] + energy[1] + energy[2];
    const share = (i: number) => Math.round(1000 * energy[i] / total) / 1000;
    return [share(0), share(1), share(2), Math.round(10 * Math.log10(total / count))];
  };

  const intro = measure(first);
  const outro = measure(n - width);
  return intro && outro ? { intro, outro } : undefined;
}

// Only the build reads the small waveform files. Never fetch a master or follow a redirect.
export async function collectProfiles(masters: Master[], signal: AbortSignal, request = fetch) {
  const profiles: MixProfiles = {};
  const pending = masters.values();
  async function worker() {
    for (const { url, offset } of pending) {
      if (signal.aborted) return;
      const endpoint = resolveMixWaveform(url);
      if (!endpoint) continue;
      try {
        const response = await request(endpoint, { signal, redirect: "error" });
        if (!response.ok) { await response.body?.cancel(); continue; }
        const start = getMixStartOffset(offset);
        const profile = measureEdges(await response.json(), start);
        if (profile) profiles[profileKey(url, start)] = profile;
      } catch { /* A missing or incomplete waveform leaves metadata matching available. */ }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  return profiles;
}

export async function buildMixProfiles(): Promise<MixProfiles> {
  if (!isSanityConfigured) return {};
  const signal = AbortSignal.timeout(8_000);
  try {
    const masters = await sanityFetch<Master[]>(query, { signal });
    const profiles = await collectProfiles(masters, signal);
    console.log(`Measured mix openings and endings for ${Object.keys(profiles).length} of ${masters.length} masters.`);
    return profiles;
  } catch {
    console.warn("Mix measurements unavailable. Shuffle will use catalogue data.");
    return {};
  }
}
