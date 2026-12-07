export type TCData = {
  cmpId?: number;
  cmpStatus?: string;
  eventStatus?: string;
  gdprApplies?: boolean;
  tcString?: string;
  listenerId?: number;
  purpose?: { consents?: Record<string, boolean> };
  vendor?: { consents?: Record<string, boolean> };
};
export type TcfApi = (command: string, version: number, callback: (data: TCData, success: boolean) => void, parameter?: number) => void;

declare global {
  interface Window {
    __tcfapi?: TcfApi;
  }
}

function hasDecision(data: TCData, success: boolean, cmpId: number): boolean {
  return success === true && data.cmpId === cmpId && data.cmpStatus === "loaded"
    && (data.eventStatus === "tcloaded" || data.eventStatus === "useractioncomplete");
}

// Conservative worldwide opt-in. Google still evaluates the full TC string.
// Configure the certified CMP to apply TCF globally; no geographic bypass.
export function hasAdvertisingConsent(data: TCData, success: boolean, cmpId: number): boolean {
  return hasDecision(data, success, cmpId) && data.gdprApplies === true && typeof data.tcString === "string" && data.tcString.length > 0
    && data.vendor?.consents?.["755"] === true
    && ["1", "3", "4"].every((purpose) => data.purpose?.consents?.[purpose] === true);
}

export function subscribeToAdvertisingConsent(
  getApi: () => TcfApi | undefined,
  cmpId: number,
  update: (allowed: boolean, decided: boolean) => void,
): () => void {
  let disposed = false;
  let api: TcfApi | undefined;
  let listenerId: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let attempts = 0;
  const remove = () => {
    if (api && listenerId !== undefined) {
      try { api("removeEventListener", 2, () => {}, listenerId); } catch { /* CMP unavailable: remain denied. */ }
      listenerId = undefined;
    }
  };
  const connect = () => {
    if (disposed) return;
    api = getApi();
    if (!api) {
      if (++attempts < 60) timer = setTimeout(connect, 500);
      return;
    }
    try {
      api("addEventListener", 2, (data, success) => {
        if (typeof data?.listenerId === "number" && Number.isSafeInteger(data.listenerId)) listenerId = data.listenerId;
        if (disposed) { remove(); return; }
        const decided = Boolean(data && hasDecision(data, success, cmpId));
        update(Boolean(data && hasAdvertisingConsent(data, success, cmpId)), decided);
      });
    } catch { update(false, false); }
  };
  connect();
  return () => { disposed = true; clearTimeout(timer); remove(); };
}
