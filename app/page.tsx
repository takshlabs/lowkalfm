import { HomeTransmissionDeck } from "@/components/HomeTransmissionDeck";
import { HorizontalContentRail } from "@/components/HorizontalContentRail";
import { MediaFrame } from "@/components/MediaFrame";
import { SiteLink } from "@/components/SiteLink";
import { sitePath } from "@/lib/site-path";

export const dynamic = "force-static";

export default function Home() {
  return (
    <main id="main-content" className="home-shell rinse-home" tabIndex={-1}>
      <HomeTransmissionDeck />

      <section className="home-city" aria-labelledby="home-city-title">
        <div className="rinse-section-head">
          <div>
            <h2 id="home-city-title">From the city</h2>
          </div>
        </div>
        <HorizontalContentRail className="city-card-row" ariaLabel="City notes">
          <SiteLink className="city-card" href={sitePath("/read")}>
            <MediaFrame variant="editorial" frameClassName="city-card-frame" src={sitePath("/art/eye-in-hand.jpg")} alt="Green collage of a face, hands, and painted eyes" fill sizes="(max-width: 760px) 88vw, 31vw" />
            <div><span>Journal</span><h3>Stories behind the sets.</h3><p>Read the room ↗</p></div>
          </SiteLink>
          <SiteLink className="city-card" href={sitePath("/go-out")}>
            <MediaFrame variant="editorial" frameClassName="city-card-frame" src={sitePath("/art/ember-bloom.jpg")} alt="Red and orange flower emerging from a dark field" fill sizes="(max-width: 760px) 88vw, 31vw" />
            <div><span>City guide</span><h3>Bengaluru is better off-screen.</h3><p>Go out ↗</p></div>
          </SiteLink>
          <SiteLink className="city-card" href={sitePath("/artists")}>
            <MediaFrame variant="editorial" frameClassName="city-card-frame" src={sitePath("/lowkal-002.jpg")} alt="Lowkal 002 archive artwork" fill sizes="(max-width: 760px) 88vw, 31vw" />
            <div><span>Artists</span><h3>Behind the decks.</h3><p>Meet the artists ↗</p></div>
          </SiteLink>
        </HorizontalContentRail>
      </section>

      <aside className="home-open-call">
        <span>Submissions open</span>
        <p>Send us a sound worth keeping.</p>
        <a href="mailto:hello@lowkal.fm?subject=Mix%20submission">Write to Lowkal ↗</a>
      </aside>
    </main>
  );
}
