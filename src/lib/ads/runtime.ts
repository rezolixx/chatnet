type AdQueue = { push: (request: Record<string, never>) => unknown };
declare global {
  interface Window {
    adsbygoogle?: AdQueue;
    __tcfapi?: import("./consent").TcfApi;
  }
}

const attempted = new WeakSet<HTMLElement>();

// Mark before push: Strict Mode, resize and navigation must never retry an
// element Google may have partially initialized, including a failed push.
export function initializeAd(element: HTMLElement, queue: AdQueue | undefined): boolean {
  if (attempted.has(element) || element.hasAttribute("data-adsbygoogle-status")) return true;
  if (!element.isConnected || element.getBoundingClientRect().width <= 0 || !queue) return false;
  attempted.add(element);
  try { queue.push({}); } catch { /* Blocked/no-fill ads must not break content. */ }
  return true;
}
