"use client";

import { SiteIcon } from "@/components/SiteIcon";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PortableText, type PortableTextComponents } from "@portabletext/react";
import type { PortableTextBlock } from "@portabletext/types";
import { MediaFrame } from "@/components/MediaFrame";
import { SiteLink } from "@/components/SiteLink";
import { isSanityConfigured, sanityFetch, storyQuery } from "@/lib/sanity";

type Post = {
  slug: string;
  title: string;
  deck: string;
  body: PortableTextBlock[];
  byline: string;
  type: string;
  imageUrl: string | null;
  imageAlt: string | null;
  publishedAt: string | null;
};

const portableTextComponents: PortableTextComponents = {
  block: { blockquote: ({ children }) => <blockquote>{children}</blockquote> },
  types: {
    pullQuote: ({ value }) => <blockquote className="reader-pullquote">{value.quote}{value.attribution ? <cite>— {value.attribution}</cite> : null}</blockquote>,
    audioEmbed: ({ value }) => <figure className="reader-audio"><figcaption>{value.title}</figcaption><audio controls src={value.url}><track kind="captions" srcLang="en" label="English" src={value.captionsUrl ?? "data:text/vtt,WEBVTT"} />Your browser cannot play this audio.</audio>{value.caption ? <small>{value.caption}</small> : null}</figure>,
    callout: ({ value }) => <aside className="reader-callout">{value.heading ? <strong>{value.heading}</strong> : null}<p>{value.text}</p></aside>,
    image: ({ value }) => value.asset?.url ? <MediaFrame variant="editorial" frameClassName="reader-inline-media" src={value.asset.url} alt={value.alt || "Editorial image"} width={1600} height={1067} /> : null
  }
};

export function ReadArticle() {
  const params = useParams<{ slug: string }>();
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug;
  return <Article key={slug} slug={slug} />;
}

function Article({ slug }: { slug: string }) {
  const [post, setPost] = useState<Post | null | undefined>(isSanityConfigured ? undefined : null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isSanityConfigured) return;
    const controller = new AbortController();
    void sanityFetch<Post | null>(storyQuery(slug), { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setPost(result); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [slug, attempt]);

  if (!post) return (
    <main id="main-content" tabIndex={-1} className="reader-page">
      <SiteLink className="reader-back" href="/read"><SiteIcon name="arrow-long-left" className="lowkal-icon--inline" /> Back to Read</SiteLink>
      {failed ? <p className="reader-status" role="alert">Cannot load the story. <button type="button" onClick={() => {
        setFailed(false);
        setAttempt(value => value + 1);
      }}>Try again</button></p> : <p className="reader-status" role="status">{post === undefined ? "Opening the piece…" : "This page is not here yet."}</p>}
    </main>
  );

  return (
    <main id="main-content" tabIndex={-1} className="reader-page">
      <article className="reader-article">
        <SiteLink className="reader-back" href="/read"><SiteIcon name="arrow-long-left" className="lowkal-icon--inline" /> Back to Read</SiteLink>
        <span className="section-kicker">{post.type}</span>
        <h1>{post.title}</h1>
        <p className="reader-deck">{post.deck}</p>
        <p className="reader-byline">By {post.byline}{post.publishedAt ? ` · ${new Date(post.publishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}` : ""}</p>
        {post.imageUrl ? <MediaFrame variant="editorial" frameClassName="reader-media" src={post.imageUrl} alt={post.imageAlt || `${post.title} artwork`} width={1600} height={1067} sizes="(max-width: 800px) 100vw, 900px" /> : null}
        <div className="reader-body"><PortableText value={post.body} components={portableTextComponents} /></div>
      </article>
    </main>
  );
}
