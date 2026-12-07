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

export function reloadIfAdDocumentChanged(): void {
  const original = document.querySelector<HTMLScriptElement>("script[data-adsense-document]")?.dataset.adsenseDocument;
  if (original && original !== documentPath()) location.reload();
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

export function observeAdSenseScript(onReady: () => void): () => void {
  const existing = document.querySelector<HTMLScriptElement>(`script[src^="${AD_SCRIPT}"]`);
  // Another loader (including a tag with a different client) must never be duplicated.
  if (existing && (existing.src !== source || !existing.hasAttribute("data-adsense-document"))) return () => {};
  const script = existing ?? document.createElement("script");
  if (script.dataset.adsenseState === "loaded") {
    onReady();
    return () => {};
  }

  script.addEventListener("load", onReady);
  if (!existing) {
    const rememberLoad = () => { script.dataset.adsenseState = "loaded"; };
    script.addEventListener("load", rememberLoad, { once: true });
    script.async = true;
    script.src = source;
    script.crossOrigin = "anonymous";
    script.dataset.adsenseDocument = documentPath();
    document.addEventListener("click", navigateInNewDocument, true);
    document.head.appendChild(script);
  }
  return () => script.removeEventListener("load", onReady);
}
