import type { SoundRecord, Track } from "./content";

export function normalizeMixText(text: string) {
  return text.toLowerCase().normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .replace(/\b(?:d b|drum\s*(?:and\s*|n\s*)?bass|d\s*n\s*b)\b/g, "drum bass dnb")
    .replace(/\b(?:uk garage|ukg)\b/g, "uk garage ukg")
    .trim();
}

export function indexMixes(records: SoundRecord[]) {
  return records.map(record => ({
    record,
    fields: normalizeMixText([record.artist, record.title, record.series, record.date, ...record.genres].join(" ")),
    tracks: (record.tracks ?? []).map(track => ({
      track, fields: normalizeMixText([track.artist, track.title].join(" "))
    }))
  }));
}

export function searchMixes(index: ReturnType<typeof indexMixes>, query: string) {
  const terms = normalizeMixText(query).split(/\s+/);
  return index.flatMap<{ record: SoundRecord; track?: Track }>(({ record, fields, tracks }) => {
    const missing = terms.filter(term => !fields.includes(term));
    if (!missing.length) return [{ record, track: undefined }];
    const match = tracks.find(item => missing.every(term => item.fields.includes(term)));
    return match ? [{ record, track: match.track }] : [];
  });
}
