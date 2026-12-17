"use client";

import { useMemo, useRef, useState } from "react";
import { SiteIcon } from "@/components/SiteIcon";
import type { SoundRecord } from "@/lib/content";
import { indexMixes, searchMixes } from "@/lib/mix-search";

export function ArchiveSearch({ records, onSelect }: { records: SoundRecord[]; onSelect: (slug: string) => void }) {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const index = useMemo(() => indexMixes(records), [records]);
  const results = useMemo(() => query.trim() ? searchMixes(index, query) : [], [index, query]);

  function clear() {
    setQuery("");
    input.current?.focus();
  }

  function select(record: SoundRecord) {
    setQuery("");
    onSelect(record.slug);
  }

  return (
    <div className="archive-search" role="search">
      <div className="archive-search-field">
        <SiteIcon name="search" size={18} />
        <input ref={input} type="search" value={query} placeholder="Artist, genre, mix or track"
          aria-label="Search the archive by artist, genre, mix or track" autoComplete="off"
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Escape" && query) { event.preventDefault(); clear(); }
            if (event.key === "Enter" && !event.nativeEvent.isComposing && results.length) select(results[0].record);
          }} />
        {query && <button type="button" aria-label="Clear search" onClick={clear}><SiteIcon name="close" size={18} /></button>}
      </div>
      <span className="archive-search-status" role="status">
        {query.trim() && (results.length ? results.length + (results.length === 1 ? " record" : " records") : "No matches. Try another artist or genre.")}
      </span>
      {results.length > 0 && <ul className="archive-results">
        {results.map(({ record, track }) => <li key={record.slug}>
          <button type="button" onClick={() => select(record)} onKeyDown={event => { if (event.key === "Escape") clear(); }}>
            <span><strong>{record.artist}</strong> · {record.title}
              <small>{track ? "Track · " + [track.artist, track.title].filter(Boolean).join(" — ") : [record.series, ...record.genres].join(" / ")}</small>
            </span>
            <SiteIcon name="arrow-bottom-right" size={18} />
          </button>
        </li>)}
      </ul>}
    </div>
  );
}
