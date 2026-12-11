"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

type HorizontalContentRailProps = {
  ariaLabel: string;
  className: string;
  children: ReactNode;
};

export function HorizontalContentRail({ ariaLabel, className, children }: HorizontalContentRailProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const [scrollState, setScrollState] = useState({ canGoBack: false, canGoForward: false });

  const syncScrollState = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;

    const maxScrollLeft = Math.max(0, rail.scrollWidth - rail.clientWidth);
    const canGoBack = rail.scrollLeft > 1;
    const canGoForward = rail.scrollLeft < maxScrollLeft - 1;
    setScrollState(current => current.canGoBack === canGoBack && current.canGoForward === canGoForward
      ? current : { canGoBack, canGoForward });
  }, []);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;

    syncScrollState();
    const observer = new ResizeObserver(syncScrollState);
    observer.observe(rail);
    rail.addEventListener("scroll", syncScrollState, { passive: true });
    return () => {
      observer.disconnect();
      rail.removeEventListener("scroll", syncScrollState);
    };
  }, [children, syncScrollState]);

  const move = (direction: -1 | 1) => {
    const rail = railRef.current;
    if (!rail) return;
    rail.scrollBy({
      left: direction * Math.max(rail.clientWidth * 0.82, 280),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
    });
  };

  return (
    <div className="horizontal-content-rail">
      {scrollState.canGoBack || scrollState.canGoForward ? (
        <div className="horizontal-content-rail-controls" aria-label={`${ariaLabel} navigation`}>
          <button type="button" onClick={() => move(-1)} disabled={!scrollState.canGoBack} aria-label={`Previous ${ariaLabel}`}>
            <ArrowLeft className="lowkal-icon" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => move(1)} disabled={!scrollState.canGoForward} aria-label={`Next ${ariaLabel}`}>
            <ArrowRight className="lowkal-icon" aria-hidden="true" />
          </button>
        </div>
      ) : null}
      <div ref={railRef} className={className} role="region" aria-label={ariaLabel}>
        {children}
      </div>
    </div>
  );
}
