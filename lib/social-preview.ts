export const siteShareDescription = "Underground electronic music palate from 🇮🇳";
export const siteShareImage = {
  url: "/social/home-v1.jpg",
  width: 1200,
  height: 630,
  alt: `Lowkal.fm. ${siteShareDescription}`
};

export const siteOpenGraph = {
  type: "website",
  siteName: "Lowkal.fm",
  title: "Lowkal.fm",
  description: siteShareDescription,
  images: [siteShareImage]
} satisfies NonNullable<import("next").Metadata["openGraph"]>;

export const mixShareImages = new Map([
  ["lowkal-002-garden-city-gallivanting", "/social/garden-v1.jpg"],
  ["takezo-redline006", "/social/redline-v1.jpg"]
]);
