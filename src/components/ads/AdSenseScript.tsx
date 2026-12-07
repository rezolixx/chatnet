"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { subscribeToAdvertisingConsent } from "@/lib/ads/consent";
import { adSenseDocument, afterHydration, documentPath, insertAdSenseScript } from "@/lib/ads/script";

export function AdSenseScript({ cmpId, pathname }: { cmpId: number; pathname: string }) {
  const { user, loading, accountRefusal } = useAuth();
  const canSubscribe = !loading && !user && !accountRefusal;

  useEffect(() => {
    if (!canSubscribe || documentPath() !== pathname) return;
    let cancelLoad: (() => void) | undefined;
    const unsubscribe = subscribeToAdvertisingConsent(() => window.__tcfapi, cmpId, (allowed, decided) => {
      if (!allowed) {
        cancelLoad?.();
        cancelLoad = undefined;
        // A completed refusal discards both the vendor code and its DOM.
        // Opening the CMP preferences alone must not reload the document.
        if (decided && adSenseDocument()) location.reload();
      } else {
        cancelLoad ??= afterHydration(() => {
          if (documentPath() !== pathname) return;
          const navigation = performance.getEntriesByType("navigation")[0];
          if (!navigation) return;
          const initial = new URL(navigation.name);
          // An editorial route reached by the client router may share a
          // document with a private page. Start a fresh document first.
          if (initial.pathname + initial.search !== pathname) {
            location.reload();
            return;
          }
          insertAdSenseScript();
        });
      }
    });
    return () => { cancelLoad?.(); unsubscribe(); };
  }, [canSubscribe, cmpId, pathname]);

  return null;
}

export function AdSenseDocumentGuard() {
  const pathname = usePathname();
  const search = useSearchParams();
  const { user, accountRefusal } = useAuth();

  // Links already use document navigation. Cover router/history updates and
  // a session change as well, before painting a destination with old ad code.
  useLayoutEffect(() => {
    const original = adSenseDocument();
    if (original && (original !== documentPath() || user || accountRefusal)) location.reload();
  }, [pathname, search, user, accountRefusal]);

  return null;
}
