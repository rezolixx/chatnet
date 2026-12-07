"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { placementMatchesPath, type AdPlacement, type AdSenseConfig } from "@/lib/ads/config";
import { subscribeToAdvertisingConsent } from "@/lib/ads/consent";
import { afterHydration, documentPath, observeAdSenseScript, reloadIfAdDocumentChanged } from "@/lib/ads/script";

type Registration = { pathname: string; placement: AdPlacement };
type AdContext = {
  config: AdSenseConfig;
  pathname: string;
  ready: boolean;
  register: (pathname: string, placement: AdPlacement) => () => void;
};
const Context = createContext<AdContext | null>(null);
export const useAdSense = () => useContext(Context);

export function AdSenseProvider({ config, children }: { config: AdSenseConfig; children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, loading, accountRefusal } = useAuth();
  const [consent, setConsent] = useState<{ cmpId: number; registration: Registration } | null>(null);
  const currentConsent = useRef<Registration | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const register = useCallback((path: string, placement: AdPlacement) => {
    const registration = { pathname: path, placement };
    setRegistrations((previous) => [...previous, registration]);
    return () => setRegistrations((previous) => previous.filter((item) => item !== registration));
  }, []);

  const mayAdvertise = config.enabled && !loading && !user && !accountRefusal;
  const active = mayAdvertise ? registrations.find((item) => item.pathname === pathname
    && config.slots[item.placement] && placementMatchesPath(item.placement, pathname)) : undefined;
  useEffect(() => {
    if (!active || !config.cmpId) return;
    const cmpId = config.cmpId;
    const unsubscribe = subscribeToAdvertisingConsent(() => window.__tcfapi, cmpId, (allowed) => {
      currentConsent.current = allowed ? active : null;
      setConsent(allowed ? { cmpId, registration: active } : null);
    });
    return () => { currentConsent.current = null; unsubscribe(); };
  }, [active, config.cmpId]);

  // Normal links leave the loaded document. This also covers a programmatic
  // client navigation, before a subsequent paint of the destination.
  useLayoutEffect(reloadIfAdDocumentChanged, [pathname]);
  const canLoad = Boolean(active && consent?.cmpId === config.cmpId && consent.registration === active);
  useEffect(() => {
    if (!canLoad) return;
    const from = documentPath();
    let stopObserving: (() => void) | undefined;
    const cancel = afterHydration(() => {
      if (!location.search && documentPath() === from && currentConsent.current === active) {
        stopObserving = observeAdSenseScript(() => setLoaded(true));
      }
    });
    return () => { cancel(); stopObserving?.(); };
  }, [active, canLoad]);

  const value = useMemo(() => ({ config, pathname, ready: canLoad && loaded, register }), [config, pathname, canLoad, loaded, register]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
