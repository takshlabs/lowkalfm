"use client";

import { CrateButton } from "./Crate";
import { openChat } from "@/lib/chat";
import { MediaFrame } from "@/components/MediaFrame";
import { SiteLink } from "@/components/SiteLink";
import { isUnlistedPath } from "@/lib/site-chrome";
import { sitePath } from "@/lib/site-path";
import { usePathname } from "next/navigation";

const links = [
  { href: "/listen", label: "Soundroom" },
  { href: "/listen/archive", label: "Archive" },
  { href: "/read", label: "Read" },
  { href: "/go-out", label: "Go out" }
];

export function SiteHeader() {
  const pathname = usePathname();

  if (isUnlistedPath(pathname)) return null;

  return (
    <>
    <SiteLink className="skip-link" href="#main-content">Skip to content</SiteLink>
    <header className="site-header">
      <SiteLink className="brand-lockup" href={sitePath("/")} aria-label="Lowkal FM home">
        <MediaFrame variant="mark" src={sitePath("/icons/icon-192.png")} alt="" width={52} height={52} priority />
        <span className="brand-name">LOWKAL.FM</span>
      </SiteLink>
      <span className="brand-scripts" aria-hidden="true">लोकल / ಲೋಕಲ್ / লোকাল</span>
      <nav className="header-nav" aria-label="Primary navigation">
        {links.map((link) => {
          const href = sitePath(link.href);
          const active = link.href === "/listen"
            ? pathname === href
            : pathname === href || pathname.startsWith(`${href}/`);
          return <SiteLink href={href} aria-current={active ? "page" : undefined} key={link.href}>{link.label}</SiteLink>;
        })}
        <CrateButton />
        <button className="chat-nav" type="button" onClick={() => openChat()} aria-haspopup="dialog">Chat</button>
      </nav>
    </header>
    </>
  );
}
