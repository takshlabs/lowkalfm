import type { Metadata } from "next";
import { SiteIcon } from "@/components/SiteIcon";
import { HomeTransmissionDeck } from "@/components/HomeTransmissionDeck";
import { HorizontalContentRail } from "@/components/HorizontalContentRail";
import { MediaFrame } from "@/components/MediaFrame";
import { SiteLink } from "@/components/SiteLink";
import { siteOpenGraph } from "@/lib/social-preview";
import { sitePath } from "@/lib/site-path";

export const dynamic = "force-static";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { ...siteOpenGraph, url: "/" }
};

export default function Home() {
  return (
    <main id="main-content" className="home-shell rinse-home" tabIndex={-1}>
      <div className="home-shader" aria-hidden="true" />

      <section className="rinse-hero" aria-labelledby="rinse-hero-title">
        <div className="rinse-hero-copy">
          <h1 id="rinse-hero-title">The city has a frequency.</h1>
          <p>Electronic music curations from the lowkality</p>
          <SiteLink href={sitePath("/listen")}>Enter soundroom <SiteIcon name="arrow-top-right" size={16} /></SiteLink>
        </div>
        <div className="rinse-hero-art">
          <MediaFrame variant="hero" frameClassName="rinse-hero-frame" src={sitePath("/art/ember-bloom.jpg")} alt="Red and orange flower emerging from a dark field" fill sizes="100vw" priority />
          <div className="rinse-hero-wash" aria-hidden="true" />
        </div>
      </section>

      <nav className="home-channel-row" aria-label="Lowkal channels">
        <SiteLink href={sitePath("/listen")}><span className="channel-index">01</span><span className="channel-spectrum" aria-hidden="true"><b /></span><strong>Listen</strong><small>Mixes and sets</small><SiteIcon name="arrow-top-right" className="channel-arrow" size={20} /></SiteLink>
        <SiteLink href={sitePath("/read")}><span className="channel-index">02</span><span className="channel-spectrum" aria-hidden="true"><b /></span><strong>Read</strong><small>City journal · BLR</small><SiteIcon name="arrow-top-right" className="channel-arrow" size={20} /></SiteLink>
        <SiteLink href={sitePath("/go-out")}><span className="channel-index">03</span><span className="channel-spectrum" aria-hidden="true"><b /></span><strong>Go out</strong><small>Bengaluru guide</small><SiteIcon name="arrow-top-right" className="channel-arrow" size={20} /></SiteLink>
        <SiteLink href={sitePath("/listen/archive")}><span className="channel-index">AR</span><span className="channel-spectrum" aria-hidden="true"><b /></span><strong>Archive</strong><small>Recorded in Bengaluru</small><SiteIcon name="arrow-top-right" className="channel-arrow" size={20} /></SiteLink>
      </nav>

      <HomeTransmissionDeck />

      <section className="home-city" aria-labelledby="home-city-title">
        <div className="rinse-section-head">
          <div>
            <span>City notes</span>
            <h2 id="home-city-title">From the city</h2>
          </div>
        </div>
        <HorizontalContentRail className="city-card-row" ariaLabel="City notes">
          <SiteLink className="city-card" href={sitePath("/read")}>
            <MediaFrame variant="editorial" frameClassName="city-card-frame" src={sitePath("/art/eye-in-hand.jpg")} alt="Green collage of a face, hands, and painted eyes" fill sizes="(max-width: 760px) 88vw, 31vw" />
            <div><span>Journal · 02</span><h3>Stories behind the sets.</h3><p>Read the room <SiteIcon name="arrow-top-right" className="lowkal-icon--inline" /></p></div>
          </SiteLink>
          <SiteLink className="city-card" href={sitePath("/go-out")}>
            <MediaFrame variant="editorial" frameClassName="city-card-frame" src={sitePath("/art/ember-bloom.jpg")} alt="Red and orange flower emerging from a dark field" fill sizes="(max-width: 760px) 88vw, 31vw" />
            <div><span>City guide · 03</span><h3>Bengaluru is better off-screen.</h3><p>Go out <SiteIcon name="arrow-top-right" className="lowkal-icon--inline" /></p></div>
          </SiteLink>
          <SiteLink className="city-card" href={sitePath("/listen/archive")}>
            <MediaFrame variant="editorial" frameClassName="city-card-frame" src={sitePath("/lowkal-002.jpg")} alt="Lowkal 002 archive artwork" fill sizes="(max-width: 760px) 88vw, 31vw" />
            <div><span>Archive · 01</span><h3>Sessions worth returning to.</h3><p>Browse records <SiteIcon name="arrow-top-right" className="lowkal-icon--inline" /></p></div>
          </SiteLink>
        </HorizontalContentRail>
      </section>

      <aside className="home-open-call">
        <span>Submissions open</span>
        <p>Send us a sound worth keeping.</p>
        <a href="mailto:hello@lowkal.fm?subject=Open%20frequency">Write to Lowkal <SiteIcon name="arrow-top-right" className="lowkal-icon--inline" /></a>
      </aside>
    </main>
  );
}
