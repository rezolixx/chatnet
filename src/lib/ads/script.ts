import { ADSENSE_PUBLISHER_ID } from "./config";

const AD_SCRIPT = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js";
const source = `${AD_SCRIPT}?client=${ADSENSE_PUBLISHER_ID}`;

export function afterHydration(run: () => void): () => void {
  let cancelled = false;
  let idle: number | undefined;
  let timer: number | undefined;
  const runIfCurrent = () => { if (!cancelled) run(); };
  const schedule = () => {
    if (typeof window.requestIdleCallback === "function") {
      idle = window.requestIdleCallback(runIfCurrent, { timeout: 1500 });
    } else {
      timer = window.setTimeout(runIfCurrent, 300);
    }
  };

  if (document.readyState === "complete") schedule();
  else window.addEventListener("load", schedule, { once: true });

  return () => {
    cancelled = true;
    window.removeEventListener("load", schedule);
    if (idle !== undefined) window.cancelIdleCallback?.(idle);
    if (timer !== undefined) window.clearTimeout(timer);
  };
}

export function documentPath(): string {
  return location.pathname + location.search;
}

export function adSenseDocument(): string | undefined {
  return document.querySelector<HTMLScriptElement>("script[data-adsense-document]")?.dataset.adsenseDocument;
}

// A loaded third-party script survives a Next client navigation. Leave this
// document through a normal browser navigation so its code cannot follow.
function navigateInNewDocument(event: MouseEvent): void {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
  if (!link || link.hasAttribute("download") || (link.target && link.target.toLowerCase() !== "_self")) return;
  const target = new URL(link.href, location.href);
  if (target.origin !== location.origin || target.pathname + target.search === documentPath()) return;
  event.preventDefault();
  location.assign(target.href);
}

export function insertAdSenseScript(): boolean {
  if (document.querySelector(`script[src^="${AD_SCRIPT}"]`)) return false;
  const script = document.createElement("script");
  script.async = true;
  script.src = source;
  script.crossOrigin = "anonymous";
  script.dataset.adsenseDocument = documentPath();
  document.addEventListener("click", navigateInNewDocument, true);
  // Back/forward cache can restore the tag after consent changed elsewhere.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });
  document.head.appendChild(script);
  return true;
}
