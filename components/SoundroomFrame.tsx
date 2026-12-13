"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { sortMixesForPlacement } from "@/lib/listen-order";
import { openCrate } from "@/lib/crate";
import { openChat } from "@/lib/chat";
import { sitePath } from "@/lib/site-path";
import { useListenContent } from "./ListenContentProvider";

const NAVIGATION_CHANNEL = "lowkal.navigation.v1";
const CATALOG_CHANNEL = "lowkal.catalog.v1";

export function SoundroomFrame() {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const router = useRouter();
  const { records, getArtist } = useListenContent();
  const mixes = useMemo(() => sortMixesForPlacement(records.filter((record) => record.showInSoundroom), "soundroomOrder").map((record, index) => {
    const artist = record.artistSlugs[0] ? getArtist(record.artistSlugs[0]) : undefined;
    const positions = [{ top: 20, left: 15 }, { top: 50, left: 60 }, { top: 14, left: 76 }, { top: 68, left: 30 }];
    const basePos = positions[index % positions.length];
    return {
      id: record.slug,
      title: record.title,
      series: record.series,
      dj: record.artist,
      date: record.date,
      genre: record.genres.join(" / ") || "Lowkal",
      playback: record.playback,
      youtubeVideoUrl: record.youtubeVideoUrl,
      artUrl: record.artwork,
      description: record.description,
      shaderMoodPrompt: record.shaderMoodPrompt,
      artistBio: artist?.shortBio || "Open the artist page for more information.",
      artistUrl: artist ? sitePath(`/artists/${artist.slug}`) : "",
      duration: record.duration,
      startOffset: record.startOffset ?? 0,
      waveformPeaksUrl: record.waveformPeaksUrl,
      synthStyle: "live",
      tracks: record.tracks,
      cloud: {
        size: index === 0 ? 350 : index === 1 ? 250 : 190,
        speedClass: index === 0 ? "fast" : "med",
        zIndex: Math.max(10, 30 - index * 5),
        basePos,
        vx: index % 2 === 0 ? 0.2 : -0.16,
        vy: index % 2 === 0 ? -0.12 : 0.1
      }
    };
  }), [getArtist, records]);

  const sendCatalog = useCallback(() => {
    frameRef.current?.contentWindow?.postMessage({ channel: CATALOG_CHANNEL, type: "catalog", mixes }, window.location.origin);
  }, [mixes]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frameRef.current?.contentWindow) return;
      const message = event.data as { channel?: string; type?: string; href?: string } | null;
      if (message?.channel === NAVIGATION_CHANNEL && message.type === "crate") {
        openCrate();
        return;
      }
      if (message?.channel === NAVIGATION_CHANNEL && message.type === "chat") {
        openChat();
        return;
      }
      if (!message || message.channel !== NAVIGATION_CHANNEL || message.type !== "navigate" || !message.href) return;

      const destination = new URL(message.href, window.location.origin);
      if (destination.origin !== window.location.origin) return;
      // Keep the root audio provider mounted, so the current playback state
      // continues unchanged when Soundroom opens another Lowkal page.
      router.push(`${destination.pathname}${destination.search}${destination.hash}`);
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [router]);

  useEffect(() => {
    sendCatalog();
  }, [sendCatalog]);

  return (
    <iframe
      ref={frameRef}
      src={sitePath("/soundroom")}
      title="Lowkal Soundroom"
      onLoad={sendCatalog}
      style={{ display: "block", width: "100%", height: "100%", border: 0 }}
    />
  );
}
