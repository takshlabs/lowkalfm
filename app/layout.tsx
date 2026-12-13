import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { Crate } from "@/components/Crate";
import { AudioProvider } from "@/components/AudioProvider";
import { ListenContentProvider } from "@/components/ListenContentProvider";
import { PersistentPlayer } from "@/components/PersistentPlayer";
import { PwaLifecycle } from "@/components/PwaLifecycle";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteChat } from "@/components/SiteChat";
import { SiteHeader } from "@/components/SiteHeader";
import { sanityCdnOrigin } from "@/lib/sanity";
import { sitePath } from "@/lib/site-path";
import "./globals.css";
import "./reimagined.css";
import "./home-transmissions.css";
import "./design-polish.css";
import "./pwa-audio.css";
import "./player-refresh.css";
import "../public/soundroom/waveform.css";
import "./spectrum-player.css";
import "./chat.css";
import "./station.css";

export const dynamic = "force-static";

export const metadata: Metadata = {
  metadataBase: new URL("https://lowkalfm.in"),
  title: "Lowkal.fm",
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    siteName: "Lowkal.fm",
    title: "Lowkal.fm",
    images: [{ url: "/lowkal-logo.jpg", width: 1000, height: 1000, alt: "Lowkal.fm" }]
  },
  twitter: {
    card: "summary",
    title: "Lowkal.fm",
    images: ["/lowkal-logo.jpg"]
  },
  icons: {
    icon: sitePath("/lowkal-logo.jpg"),
    shortcut: sitePath("/lowkal-logo.jpg"),
    apple: "/icons/apple-touch-icon.png"
  },
  appleWebApp: {
    capable: true,
    title: "Lowkal",
    statusBarStyle: "black-translucent"
  },
  applicationName: "Lowkal"
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0e0e0d"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        {sanityCdnOrigin ? <link rel="preconnect" href={sanityCdnOrigin} crossOrigin="anonymous" /> : null}
        <link rel="preconnect" href="https://lowkal-audio-sync.lowkal-audio-737a.workers.dev" crossOrigin="anonymous" />
      </head>
      <body>
        <ListenContentProvider>
          <AudioProvider>
            <SiteHeader />
            {children}
            <SiteFooter />
            <PersistentPlayer />
            <SiteChat />
            <Crate />
            <PwaLifecycle />
          </AudioProvider>
        </ListenContentProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
