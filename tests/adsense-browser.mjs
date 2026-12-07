// Production builds with a read-only local upstream and a mocked CMP and ad tag.
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { startAdSenseFixture } from "./fixtures/adsense-upstream.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { name } = require("../package.json");
const isChatnet = name === "chatnet-site";
const site = isChatnet ? "chatnet.fr" : "tchat.chat";
const origin = "http://127.0.0.1:" + (process.env.ADSENSE_TEST_PORT || 3188);
const flag = isChatnet ? "CHATNET_ADSENSE_ENABLED" : "ADSENSE_ENABLED";
const next = resolve("node_modules/next/dist/bin/next");
const article = "/blog/guide-local-1";
const ad = ".google-auto-placed";
const script = 'script[src*="/adsbygoogle.js"]';
const fixture = await startAdSenseFixture(site);
let browser;
let server;

async function stop() {
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
}
async function serve(enabled) {
  const env = {
    ...process.env, NEXT_TELEMETRY_DISABLED: "1", API_BASE_URL: fixture.origin,
    BLOG_MULTISITE_API_ENABLED: "true", BLOG_API_BASE_URL: fixture.origin,
    [flag]: String(enabled), ADSENSE_CMP_ID: "300",
  };
  const build = spawn(process.execPath, [next, "build"], { env, stdio: "inherit" });
  const [status] = await once(build, "exit");
  assert.equal(status, 0, "production build");
  server = spawn(process.execPath, [next, "start", "--hostname", "127.0.0.1", "--port", new URL(origin).port], { env, stdio: "inherit" });
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null || server.signalCode !== null) throw Error("Next server exited");
    try { if ((await fetch(origin + "/ads.txt")).ok) return; } catch {}
    await new Promise((done) => setTimeout(done, 200));
  }
  throw Error("Next server readiness timeout");
}

async function scenario(run, { mode = "granted", width = 1440, theme = "light" } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 950 }, colorScheme: theme, isMobile: width < 500, hasTouch: width < 500 });
  const requests = [];
  const errors = [];
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin && url.pathname === "/api/auth/me" && mode === "member") {
      return route.fulfill({ json: { user: { nickname: "MembreLocal", avatar: null } } });
    }
    if (url.origin === origin || url.origin === fixture.origin) return route.continue();
    if (url.origin !== "https://pagead2.googlesyndication.com" || !url.pathname.endsWith("/adsbygoogle.js")) return route.abort();
    requests.push(url.href);
    if (mode === "blocked") return route.abort("blockedbyclient");
    return route.fulfill({ contentType: "application/javascript", body: `
      window.__adStarted = { readyState: document.readyState, loadEnded: performance.getEntriesByType('navigation')[0].loadEventEnd };
      const placement = document.createElement('aside');
      placement.className = 'google-auto-placed';
      placement.style.cssText = 'width:100%;height:90px';
      placement.textContent = 'Annonce automatique simulée';
      document.querySelector('main').appendChild(placement);
    ` });
  });
  await context.addInitScript(({ mode, theme, site }) => {
    localStorage.setItem(site === "chatnet.fr" ? "chatnet-theme" : "tchat_theme", theme);
    window.__metrics = { lcp: null, cls: 0 };
    for (const type of ["largest-contentful-paint", "layout-shift"]) {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (type === "largest-contentful-paint") window.__metrics.lcp = entry.startTime;
          else if (!entry.hadRecentInput) window.__metrics.cls += entry.value;
        }
      }).observe({ type, buffered: true });
    }
    if (mode === "missing") return;
    const listeners = new Map();
    let id = 0;
    const data = (allowed, listenerId, eventStatus = "useractioncomplete") => ({
      listenerId, cmpId: mode === "wrong-cmp" ? 301 : 300, cmpStatus: "loaded",
      eventStatus, gdprApplies: true, tcString: "simulated-tc-string",
      vendor: { consents: { 755: allowed } }, purpose: { consents: { 1: allowed, 3: allowed, 4: allowed } },
    });
    const allowed = () => (sessionStorage.getItem("simulated-consent") ?? String(!["denied", "delayed"].includes(mode))) === "true";
    window.__setConsent = (value) => {
      sessionStorage.setItem("simulated-consent", String(value));
      listeners.forEach((callback, key) => callback(data(value, key), true));
    };
    window.__openCmp = () => listeners.forEach((callback, key) => callback(data(allowed(), key, "cmpuishown"), true));
    window.__listenerCount = () => listeners.size;
    window.__tcfapi = (command, _version, callback, parameter) => {
      if (command === "addEventListener") {
        listeners.set(++id, callback);
        callback(data(allowed(), id), true);
      } else if (command === "removeEventListener") {
        listeners.delete(parameter);
        callback({}, true);
      }
    };
  }, { mode, theme, site });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(20000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && /hydration|hydrating|418|didn't match|does not match/i.test(message.text())) errors.push(message.text());
  });
  try {
    await run(page, requests);
    assert.deepEqual(errors, [], "browser and React hydration errors");
  } finally {
    await context.close();
  }
}

async function empty(page, path) {
  await page.goto(origin + path);
  assert.equal(await page.locator(script).count(), 0, path);
}

try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
  await serve(true);
  assert.equal((await (await fetch(origin + "/ads.txt")).text()).trim(), "google.com, pub-1468602529103450, DIRECT, f08c47fec0942fa0");
  for (const mode of ["denied", "missing", "wrong-cmp", "blocked"]) {
    await scenario(async (page, requests) => {
      await page.goto(origin + "/blog");
      if (mode !== "missing") await page.waitForFunction(() => window.__listenerCount() === 1);
      if (mode === "blocked") await page.locator(script).waitFor({ state: "attached" });
      else await page.waitForTimeout(400);
      assert.equal(requests.length, mode === "blocked" ? 1 : 0, mode);
      assert.equal(await page.locator("ins.adsbygoogle").count(), 0);
      assert.equal(await page.locator(ad).count(), 0);
    }, { mode });
  }

  await scenario(async (page, requests) => {
    const ssr = await fetch(origin + "/blog").then((response) => response.text());
    assert.doesNotMatch(ssr, /<script[^>]+src="https:\/\/pagead2/);
    await page.goto(origin + "/blog");
    await page.waitForFunction(() => window.__listenerCount() === 1);
    assert.equal(requests.length, 0);
    await page.evaluate(() => window.__setConsent(true));
    await page.locator(ad).waitFor({ state: "attached" });
    await page.evaluate(() => window.__openCmp());
    assert.equal(await page.locator(ad).count(), 1);
    await page.evaluate(() => window.__setConsent(true));
    assert.equal(await page.locator(script).count(), 1);
    assert.equal(requests.length, 1);

    await Promise.all([
      page.waitForNavigation({ waitUntil: "load" }),
      page.evaluate(() => window.__setConsent(false)),
    ]);
    await page.waitForFunction(() => window.__listenerCount() === 1);
    assert.equal(await page.locator(ad).count(), 0);
    assert.equal(await page.locator(script).count(), 0);
    assert.equal(requests.length, 1);
    await page.evaluate(() => window.__setConsent(true));
    await page.locator(ad).waitFor();
    assert.equal(await page.locator(script).count(), 1);
    assert.equal(requests.length, 2);

    const privateDoc = page.waitForRequest((request) => request.isNavigationRequest() && new URL(request.url()).pathname === "/connexion");
    await Promise.all([
      privateDoc,
      page.waitForURL(origin + "/connexion", { waitUntil: "load" }),
      page.locator('a[href="/connexion"]:visible').first().click(),
    ]);
    assert.equal(await page.evaluate(() => window.__adStarted), undefined);
    assert.equal(await page.locator(script).count(), 0);
    assert.equal(requests.length, 2);

    // Returning through Next's link starts a clean document before Auto Ads.
    const editorialDoc = page.waitForRequest((request) => request.isNavigationRequest() && new URL(request.url()).pathname === "/blog");
    await page.locator('a[href="/blog"]:visible').first().click();
    await editorialDoc;
    await page.locator(ad).waitFor();
    assert.equal(requests.length, 3);

    // Simulate a document restored after its cached CMP state became stale.
    await Promise.all([
      page.waitForNavigation({ waitUntil: "load" }),
      page.evaluate(() => {
        sessionStorage.setItem("simulated-consent", "false");
        dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
      }),
    ]);
    await page.waitForFunction(() => window.__listenerCount() === 1);
    assert.equal(await page.locator(ad).count(), 0);
    assert.equal(await page.locator(script).count(), 0);
    assert.equal(requests.length, 3);
  }, { mode: "delayed" });

  await scenario(async (page, requests) => {
    const paths = ["/", "/connexion", "/inscription", "/profil", "/tchat", "/chat", "/messages", "/admin",
      "/confidentialite", "/blog/absent", "/blog?page=2", "/blog?q=none", "/blog?q=guide", article + "?preview=1"];
    for (const path of paths) await empty(page, path);
    assert.equal(requests.length, 0);
  });

  await scenario(async (page, requests) => {
    await page.goto(origin + "/blog");
    await page.locator('a[href="/profil"]:visible').first().waitFor();
    assert.equal(await page.evaluate(() => window.__listenerCount()), 0);
    assert.equal(requests.length, 0);
    assert.equal(await page.locator(script).count(), 0);
  }, { mode: "member" });

  await scenario(async (page, requests) => {
    await page.goto(origin + article);
    await page.locator(ad).waitFor();
    const destination = page.waitForRequest((request) => request.isNavigationRequest() && new URL(request.url()).pathname === "/salons");
    await Promise.all([
      destination,
      page.waitForURL(origin + "/salons", { waitUntil: "load" }),
      page.locator('main a[href="/salons"]:visible').first().tap(),
    ]);
    assert.equal(await page.locator(script).count(), 0);
    assert.equal(requests.length, 1);
  }, { width: 390 });

  await scenario(async (page, requests) => {
    await page.goto(origin + "/blog/guide-court");
    await page.locator(ad).waitFor();
    assert.equal(requests.length, 1);
  });

  const measurements = [];
  for (const width of [320, 390, 768, 1440]) {
    for (const theme of ["light", "dark"]) {
      for (const path of ["/blog", article]) {
        await scenario(async (page, requests) => {
          await page.goto(origin + path);
          await page.locator(ad).waitFor({ state: "attached" });
          assert.equal(await page.locator('meta[name="google-adsense-account"]').getAttribute("content"), "ca-pub-1468602529103450");
          assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://" + site + path);
          assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
          if (path === article) {
            assert.equal(await page.locator("article h2").first().textContent(), "Comprendre les discussions");
            assert.equal(await page.locator("article ul li").count(), 2);
            assert.equal(await page.locator("article table tbody tr").count(), 1);
          }
          assert.equal(await page.locator(script).count(), 1);
          const stats = await page.evaluate(async (ad) => {
            await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
            const rect = document.querySelector(ad).getBoundingClientRect();
            return { ...window.__metrics, ...window.__adStarted,
              width: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth,
              left: rect.left, right: rect.right, height: rect.height };
          }, ad);
          assert.equal(stats.readyState, "complete");
          assert.ok(stats.loadEnded > 0);
          assert.equal(requests.length, 1);
          assert.equal(stats.overflow, false, `${path} ${width}px ${theme} overflows`);
          assert.ok(stats.left >= 0 && stats.right <= stats.width);
          assert.equal(stats.height, 90);
          assert.ok(stats.cls < 0.1, `${path} ${width}px ${theme} CLS: ${stats.cls}`);
          measurements.push({ path, width, theme, cls: stats.cls, lcp: stats.lcp });
        }, { width, theme });
      }
    }
  }
  console.log(JSON.stringify({ layouts: measurements.length, maxCLS: Math.max(...measurements.map(({ cls }) => cls)),
    maxLCPms: Math.max(...measurements.map(({ lcp }) => lcp ?? 0)) }));
  await stop();

  await serve(false);
  await scenario(async (page, requests) => {
    for (const path of ["/", "/blog", article]) await empty(page, path);
    assert.equal(requests.length, 0);
    assert.equal(await page.locator('meta[name="google-adsense-account"]').count(), 1);
  });
  console.log(`AdSense browser QA passed for ${site}`);
} finally {
  await stop();
  await browser?.close();
  await fixture.close();
}
