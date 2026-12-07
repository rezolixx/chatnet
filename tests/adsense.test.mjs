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
const { configuredCmpId, ADSENSE_PUBLISHER_ID } = module("config");
const enabled = { CHATNET_ADSENSE_ENABLED: "true", ADSENSE_CMP_ID: "300" };
const consent = { cmpId: 300, cmpStatus: "loaded", eventStatus: "tcloaded", gdprApplies: true, tcString: "mock-only", listenerId: 7, vendor: { consents: { 755: true } }, purpose: { consents: { 1: true, 3: true, 4: true } } };

test("Auto Ads require this site's opt-in and a valid CMP ID", () => {
  assert.equal(configuredCmpId({}), null);
  assert.equal(configuredCmpId({ ADSENSE_ENABLED: "true", ADSENSE_CMP_ID: "300" }), null);
  assert.equal(configuredCmpId({ ...enabled, CHATNET_ADSENSE_ENABLED: "TRUE" }), null);
  for (const value of [undefined, "", "-1", "300x", "0"]) {
    assert.equal(configuredCmpId({ ...enabled, ADSENSE_CMP_ID: value }), null);
  }
  assert.equal(configuredCmpId(enabled), 300);
  assert.equal(ADSENSE_PUBLISHER_ID, "ca-pub-1468602529103450");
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
  const dispose = subscribeToAdvertisingConsent(() => api, 300, (value, decided) => states.push([value, decided]));
  callback({ ...consent, eventStatus: "cmpuishown" }, true);
  callback({ ...consent, purpose: { consents: {} } }, true);
  callback({ cmpStatus: "error" }, false);
  dispose();
  callback({ ...consent, listenerId: 8 }, true);
  assert.deepEqual(states, [[true, true], [false, false], [false, true], [false, false]]);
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

test("short articles stay excluded without requiring a manual section boundary", () => {
  const { isSubstantialArticle } = module("editorial");
  const paragraph = { type: "paragraph", text: "lecture ".repeat(300).trim() };
  assert.equal(isSubstantialArticle([paragraph]), false);
  assert.equal(isSubstantialArticle([paragraph, paragraph]), true);
  assert.equal(isSubstantialArticle([{ type: "heading", text: "lecture ".repeat(601) }]), false);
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

test("only one plain async publisher tag is inserted per document", () => {
  const tags = [];
  const document = {
    querySelector: () => tags[0],
    createElement: () => ({ dataset: {} }),
    head: { appendChild: (tag) => tags.push(tag) },
    addEventListener: () => {},
  };
  const { adSenseDocument, insertAdSenseScript } = module("script", { document, location: { pathname: "/blog", search: "" } });
  assert.equal(insertAdSenseScript(), true);
  assert.equal(insertAdSenseScript(), false);
  assert.equal(tags.length, 1);
  assert.equal(adSenseDocument(), "/blog");
  assert.equal(tags[0].async, true);
  assert.equal(tags[0].crossOrigin, "anonymous");
  assert.equal(tags[0].src, "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1468602529103450");
});
