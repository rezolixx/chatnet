"use client";

import { useEffect, useRef } from "react";
import { placementMatchesPath, type AdPlacement } from "@/lib/ads/config";
import { initializeAd } from "@/lib/ads/runtime";
import { useAdSense } from "./AdSenseProvider";

export function AdSenseUnit({ placement, className = "" }: { placement: AdPlacement; className?: string }) {
  const context = useAdSense();
  if (!context?.config.enabled || !context.config.slots[placement] || !placementMatchesPath(placement, context.pathname)) return null;
  return <ConfiguredUnit key={`${context.pathname}:${placement}`} placement={placement} className={className} />;
}

function ConfiguredUnit({ placement, className }: { placement: AdPlacement; className: string }) {
  const context = useAdSense()!;
  const { config, pathname, ready, register } = context;
  const element = useRef<HTMLModElement>(null);
  useEffect(() => register(pathname, placement), [register, pathname, placement]);
  useEffect(() => {
    const ad = element.current;
    if (!ready || !ad) return;
    let disposed = false;
    const initialize = () => !disposed && initializeAd(ad, window.adsbygoogle);
    if (initialize()) return;
    const observer = new ResizeObserver(() => { if (initialize()) observer.disconnect(); });
    observer.observe(ad);
    return () => { disposed = true; observer.disconnect(); };
  }, [ready]);

  return <aside aria-label="Publicité" aria-hidden={!ready || undefined} className={`adsense-unit ${className}`} data-ad-placement={placement}>
    <span className="adsense-label">Publicité</span>
    <div className="adsense-space">
      {ready && <ins ref={element} className="adsbygoogle" style={{ display: "block", width: "100%", height: 250 }}
        data-ad-client={config.publisherId} data-ad-slot={config.slots[placement]} />}
    </div>
  </aside>;
}
