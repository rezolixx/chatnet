import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function module(name, globals = {}) {
  const exports = {};
  const source = readFileSync(new URL(`../src/lib/ads/${name}.ts`, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(`(function(exports, require) { ${code}\n })`, globals)(exports, () => module("config"));
  return exports;
}
const { readAdSenseConfig, placementMatchesPath } = module("config");
// Synthetic IDs used exclusively with mocks, never copied into operator config.
const enabled = { CHATNET_ADSENSE_ENABLED: "true", ADSENSE_CMP_ID: "300", ADSENSE_SLOT_BLOG_LIST: "2222222222", ADSENSE_SLOT_ARTICLE: "3333333333" };
const consent = { cmpId: 300, cmpStatus: "loaded", eventStatus: "tcloaded", gdprApplies: true, tcString: "mock-only", listenerId: 7, vendor: { consents: { 755: true } }, purpose: { consents: { 1: true, 3: true, 4: true } } };

test("ads default off; CMP and distinct numeric slots are required", () => {
  assert.equal(readAdSenseConfig({}).enabled, false);
  assert.equal(readAdSenseConfig({ ...enabled, CHATNET_ADSENSE_ENABLED: "TRUE" }).enabled, false);
  for (const value of [undefined, "", "-1", "300x", "0"]) assert.equal(readAdSenseConfig({ ...enabled, ADSENSE_CMP_ID: value }).enabled, false);
  const config = readAdSenseConfig(enabled);
  assert.equal(config.enabled, true);
  assert.equal(config.publisherId, "ca-pub-1468602529103450");
  for (const value of ["", "fake", "0000000000", "123", " 1111111111"]) assert.equal(readAdSenseConfig({ ...enabled, ADSENSE_SLOT_BLOG_LIST: value }).slots["blog-list"], null);
  const duplicate = readAdSenseConfig({ ...enabled, ADSENSE_SLOT_ARTICLE: enabled.ADSENSE_SLOT_BLOG_LIST });
  assert.equal(duplicate.slots["blog-list"], null);
  assert.equal(duplicate.slots.article, null);
  assert.equal(duplicate.enabled, false);
});

test("placements reject every sensitive route and misplaced public unit", () => {
  assert.equal(placementMatchesPath("blog-list", "/blog"), true);
  assert.equal(placementMatchesPath("article", "/blog/guide-du-tchat"), true);
  for (const path of ["/", "/tchat", "/chat", "/admin", "/messages", "/connexion", "/inscription", "/profil", "/parametres", "/assistance", "/membres/member", "/blog/../profil", "/blog/a/b"]) {
    for (const placement of ["blog-list", "article"]) assert.equal(placementMatchesPath(placement, path), false);
  }
  assert.equal(placementMatchesPath("article", "/"), false);
});

test("consent rejects missing, stale, loading, refused and unknown-region signals", () => {
  const { hasAdvertisingConsent } = module("consent");
  assert.equal(hasAdvertisingConsent(consent, true, 300), true);
  assert.equal(hasAdvertisingConsent({ ...consent, eventStatus: "useractioncomplete" }, true, 300), true);
  for (const change of [{ cmpId: 7 }, { cmpStatus: "stub" }, { cmpStatus: "error" }, { eventStatus: "cmpuishown" }, { gdprApplies: undefined }, { gdprApplies: false }, { tcString: "" }, { vendor: undefined }, { purpose: { consents: { 1: true, 3: false, 4: true } } }]) assert.equal(hasAdvertisingConsent({ ...consent, ...change }, true, 300), false);
  assert.equal(hasAdvertisingConsent(consent, false, 300), false);
  assert.equal(hasAdvertisingConsent(consent, true, 7), false);
});

test("TCF subscription tracks revocation and cleans up immediate and late listeners", () => {
  const { subscribeToAdvertisingConsent } = module("consent", { setTimeout, clearTimeout });
  const states = [], removed = [];
  let callback;
  const api = (command, version, handler, id) => {
    assert.equal(version, 2);
    if (command === "addEventListener") { callback = handler; handler(consent, true); }
    else removed.push(id);
  };
  const dispose = subscribeToAdvertisingConsent(() => api, 300, (value) => states.push(value));
  callback({ ...consent, purpose: { consents: {} } }, true);
  callback({ cmpStatus: "error" }, false);
  dispose();
  callback({ ...consent, listenerId: 8 }, true);
  assert.deepEqual(states, [true, false, false]);
  assert.deepEqual(removed, [7, 8]);
  let late;
  const cleanup = subscribeToAdvertisingConsent(() => (command, version, handler, id) => {
    if (command === "addEventListener") late = handler; else removed.push(id);
  }, 300, () => assert.fail("Disposed listener must not update"));
  cleanup(); late({ ...consent, listenerId: 9 }, true);
  assert.equal(removed.at(-1), 9);
});

test("missing CMP polling is bounded and cancellable; errors stay denied", () => {
  const timers = [];
  let polls = 0, cleared = 0;
  const { subscribeToAdvertisingConsent } = module("consent", { setTimeout: (callback) => { timers.push(callback); return 1; }, clearTimeout: () => cleared++ });
  const cleanup = subscribeToAdvertisingConsent(() => { polls++; return undefined; }, 300, () => assert.fail());
  while (timers.length) timers.shift()();
  assert.equal(polls, 60);
  cleanup(); assert.equal(cleared, 1);
  const cancel = subscribeToAdvertisingConsent(() => { polls++; return undefined; }, 300, () => assert.fail());
  cancel(); const before = polls; timers.shift()(); assert.equal(polls, before);
  const states = [];
  subscribeToAdvertisingConsent(() => () => { throw Error("CMP failure"); }, 300, (value) => states.push(value))();
  assert.deepEqual(states, [false]);
});

test("each connected, measurable ad initializes once, even after a partial failure", () => {
  const { initializeAd } = module("runtime");
  let pushes = 0, width = 0;
  const element = { isConnected: true, hasAttribute: () => false, getBoundingClientRect: () => ({ width }) };
  const queue = { push: () => pushes++ };
  assert.equal(initializeAd(element, queue), false);
  width = 320; assert.equal(initializeAd(element, undefined), false);
  assert.equal(initializeAd(element, queue), true);
  assert.equal(initializeAd(element, queue), true); assert.equal(pushes, 1);
  const detached = { ...element, isConnected: false };
  assert.equal(initializeAd(detached, queue), false);
  const alreadyUsed = { ...element, hasAttribute: () => true };
  initializeAd(alreadyUsed, queue); assert.equal(pushes, 1);
  const failed = { ...element };
  initializeAd(failed, { push: () => { pushes++; throw Error("Blocked"); } });
  initializeAd(failed, queue); assert.equal(pushes, 2);
  initializeAd({ ...element }, queue); assert.equal(pushes, 3);
});

test("article insertion preserves complete blocks and requires a substantial H2 boundary", () => {
  const { articleAdIndex } = module("article-placement");
  const paragraph = { type: "paragraph", text: "lecture ".repeat(350).trim() };
  const blocks = [{ type: "heading", level: 2, text: "Première section" }, paragraph, { type: "heading", level: 2, text: "Deuxième section" }, paragraph];
  assert.equal(articleAdIndex(blocks), 2);
  assert.equal(articleAdIndex([paragraph, paragraph]), null);
  assert.equal(articleAdIndex([{ ...blocks[0], level: 3 }, paragraph, blocks[2], paragraph]), null);
  assert.equal(articleAdIndex([blocks[0], { ...paragraph, text: "Court" }, blocks[2], paragraph]), null);

});

test("ads.txt authorizes the supplied publisher exactly once", () => {
  const file = readFileSync(new URL("../public/ads.txt", import.meta.url), "utf8");
  assert.equal(file.trim(), "google.com, pub-1468602529103450, DIRECT, f08c47fec0942fa0");
});

test("script waits for the completed document and a cancellable idle callback", () => {
  let load, idle, runs = 0, cancelled = 0;
  const document = { readyState: "loading" };
  const window = {
    addEventListener: (_event, callback) => { load = callback; },
    removeEventListener: () => {},
    requestIdleCallback: (callback) => { idle = callback; return 1; },
    cancelIdleCallback: () => { cancelled++; },
  };
  const { afterHydration } = module("script", { document, window });
  const stop = afterHydration(() => { runs++; });
  assert.equal(idle, undefined);
  load();
  assert.equal(runs, 0);
  stop();
  idle();
  assert.equal(runs, 0);
  assert.equal(cancelled, 1);
  document.readyState = "complete";
  afterHydration(() => { runs++; });
  idle();
  assert.equal(runs, 1);
});

test("only one plain async publisher tag is inserted and reused", () => {
  const tags = [];
  const listeners = new Set();
  const tag = {
    dataset: {},
    hasAttribute: (name) => name === "data-adsense-document" && Boolean(tag.dataset.adsenseDocument),
    addEventListener: (_type, callback) => listeners.add(callback),
    removeEventListener: (_type, callback) => listeners.delete(callback),
  };
  const document = {
    querySelector: () => tags[0], createElement: () => tag,
    head: { appendChild: (created) => tags.push(created) },
    addEventListener: () => {},
  };
  const { observeAdSenseScript } = module("script", { document, location: { pathname: "/blog", search: "" } });
  let ready = 0;
  const unsub = observeAdSenseScript(() => { ready++; });
  unsub();
  observeAdSenseScript(() => { ready++; });
  assert.equal(tags.length, 1);
  assert.equal(tag.async, true);
  assert.equal(tag.crossOrigin, "anonymous");
  assert.equal(tag.src, "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1468602529103450");
  for (const invoke of listeners) invoke();
  assert.equal(ready, 1);
  observeAdSenseScript(() => { ready++; });
  assert.equal(ready, 2);
  assert.equal(tags.length, 1);
});
