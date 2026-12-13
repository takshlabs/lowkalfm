import type { SoundRecord } from "./content";

export const crateKey = "lowkal:crate:v1";
export const crateOpenEvent = "lowkal:open-crate";

export function openCrate() {
  window.dispatchEvent(new Event(crateOpenEvent));
}

export function readSaved(raw: string | null): string[] {
  try {
    const data: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(data)) return [];
    return [...new Set(data.filter((slug): slug is string => typeof slug === "string" && !!slug.trim()))];
  } catch {
    return [];
  }
}

export function toggleSaved(storage: Pick<Storage, "getItem" | "setItem">, slug: string) {
  const saved = readSaved(storage.getItem(crateKey));
  const remove = saved.includes(slug);
  storage.setItem(crateKey, JSON.stringify(remove ? saved.filter(item => item !== slug) : [slug, ...saved]));
  return !remove;
}

// Resolve saved IDs against the current catalogue. Never keep old CMS data.
export function crateRecords(records: SoundRecord[], saved: string[]) {
  const visible = records.filter(record => record.showOnHome || record.showInArchive || record.showInSoundroom || record.showInPlayer);
  const bySlug = new Map(visible.map(record => [record.slug, record]));
  return {
    visible,
    mixes: saved.flatMap(slug => bySlug.get(slug) ?? [])
  };
}

export function surpriseMix(records: SoundRecord[], current: string, random = Math.random) {
  const playable = records.filter(record => record.playback);
  const others = playable.filter(record => record.slug !== current);
  return others[Math.floor(random() * others.length)] ?? playable[0];
}
