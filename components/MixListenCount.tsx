"use client";

import { useEffect, useRef } from "react";
import type { SoundRecord } from "@/lib/content";
import { formatMixListenCount, getMixListenCount } from "@/lib/mix-listens";
import { useListenContent } from "./ListenContentProvider";

export function MixListenCount({ record, compact = false }: { record: SoundRecord; compact?: boolean }) {
  const { listenCounts, watchCount } = useListenContent();
  const marker = useRef<HTMLElement>(null);
  const { slug, listenCount } = record;
  const count = Math.max(listenCounts[slug] ?? 0, getMixListenCount(slug, listenCount));

  useEffect(() => {
    const target = marker.current;
    if (!target || typeof IntersectionObserver === "undefined") return;
    let stop: (() => void) | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) stop ??= watchCount(slug);
      else { stop?.(); stop = undefined; }
    });
    observer.observe(target);
    return () => { observer.disconnect(); stop?.(); };
  }, [slug, watchCount]);

  const label = count === 1 ? "play" : "plays";
  const Tag = compact ? "small" : "span";
  return (
    <Tag className="mix-listen-count" aria-label={`${count} ${label}`}>
      <i ref={marker} aria-hidden="true" />
      {compact ? <><strong aria-hidden="true">{formatMixListenCount(count)}</strong><span aria-hidden="true">{label}</span></> : `${formatMixListenCount(count)} ${label}`}
    </Tag>
  );
}
