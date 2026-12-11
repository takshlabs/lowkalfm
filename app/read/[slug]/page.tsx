import { ReadArticle } from "@/components/ReadArticle";

import { isSanityConfigured, sanityFetch, storySlugsQuery } from "@/lib/sanity";

export async function generateStaticParams() {
  const stories = isSanityConfigured ? await sanityFetch<string[]>(storySlugsQuery) : [];
  return [...new Set(stories.filter(Boolean))].map((slug) => ({ slug }));
}

export default function ReadArticlePage() {
  return <ReadArticle />;
}
