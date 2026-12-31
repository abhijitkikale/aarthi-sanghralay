import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const FILES = ["index.html", "content.json", "js/app.js"];
const SCOPE = "https://example.test/aarti/";
const body = (file) => `this version of ${file}`;
const HASHES = Object.fromEntries(FILES.map((f) => [f, createHash("sha256").update(body(f)).digest("hex")]));

function worker({ caches: existing = [], fail = null, stale = null } = {}) {
  const source = readFileSync(new URL("../app/sw.js", import.meta.url), "utf-8")
    .replace("__VERSION__", "v2").replace("__FILES__", JSON.stringify(HASHES));
  const stores = new Map(existing.map((name) => [name, new Map()]));
  const fetched = [];
  const handlers = {};
  const skipped = [];
  class Request {
    constructor(url, init = {}) { this.url = new URL(url, SCOPE).href; this.cache = init.cache; this.method = "GET"; this.mode = init.mode ?? "cors"; }
  }
  const fetch = async (request) => {
    fetched.push([request.url, request.cache]);
    if (request.url.endsWith(fail)) return { ok: false };
    const path = request.url.replace(SCOPE, "");
    const data = new TextEncoder().encode(path === stale ? "an older copy" : body(path));
    return { ok: true, clone() { return this; }, async arrayBuffer() { return data.buffer; } };
  };
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    const key = (r) => new URL(r.url ?? r, SCOPE).href;
    return {
      async addAll(requests) {
        const got = await Promise.all(requests.map(async (r) => [r, await fetch(r)]));
        if (got.some(([, res]) => !res.ok)) throw new TypeError("bad response");
        for (const [r, res] of got) store.set(key(r), res);
      },
      async match(r) { return store.get(key(r)); },
      async put(r, res) { store.set(key(r), res); },
      async keys() { return [...store.keys()]; },
    };
  };
  const caches = { open, keys: async () => [...stores.keys()], delete: async (n) => stores.delete(n) };
  const self = { location: new URL("sw.js", SCOPE), clients: { claim: async () => {} }, skipWaiting: () => { skipped.push(true); }, addEventListener: (type, fn) => { handlers[type] = fn; } };
  new Function("self", "caches", "fetch", "Request", "URL", source)(self, caches, fetch, Request, URL);
  const fire = async (type, request) => {
    const waits = [];
    let response;
    handlers[type]({ request, waitUntil: (p) => waits.push(p), respondWith: (p) => { response = p; } });
    const result = await response;
    await Promise.all(waits);
    return result;
  };
  return { stores, fetched, fire, Request, handlers, skipped };
}

test("install saves every file, bypassing the browser's own cache", async () => {
  const w = worker();
  await w.fire("install");
  assert.deepEqual(w.fetched.map(([url, mode]) => [url.replace(SCOPE, ""), mode]), FILES.map((f) => [f, "reload"]));
  assert.equal(w.stores.get("aarti-v2").size, 3);
});

test("one failed file fails the whole install", async () => {
  const w = worker({ fail: "content.json" });
  await assert.rejects(w.fire("install"));
  assert.equal(w.stores.get("aarti-v2").size, 0);
});

test("an old copy of one file fails the install, so versions never mix", async () => {
  const w = worker({ stale: "content.json" });
  await assert.rejects(w.fire("install"));
  assert.equal(w.stores.get("aarti-v2").size, 0);
});

test("an old copy fetched later is shown but not saved", async () => {
  const w = worker({ stale: "js/app.js" });
  assert.ok(await w.fire("fetch", new w.Request("js/app.js")));
  assert.equal(w.stores.get("aarti-v2").size, 0);
});

test("activate removes only this app's old caches", async () => {
  const w = worker({ caches: ["aarti-v1", "aarti-v2", "small-tools-v14", "food-corner"] });
  await w.fire("activate");
  assert.deepEqual([...w.stores.keys()].sort(), ["aarti-v2", "food-corner", "small-tools-v14"]);
});

test("if another app cleared the saved files, opening the app saves them all again", async () => {
  const w = worker();
  await w.fire("fetch", new w.Request("./", { mode: "navigate" }));
  assert.equal(w.stores.get("aarti-v2").size, 3);
});

test("a saved file is served without the network", async () => {
  const w = worker();
  await w.fire("install");
  w.fetched.length = 0;
  assert.ok(await w.fire("fetch", new w.Request("js/app.js")));
  assert.ok(await w.fire("fetch", new w.Request("./", { mode: "navigate" })));
  assert.deepEqual(w.fetched, []);
});

test("other sites are not handled", async () => {
  const w = worker();
  assert.equal(await w.fire("fetch", new w.Request("https://elsewhere.test/x")), undefined);
  assert.deepEqual(w.fetched, []);
});

test("a waiting version takes over only when the page asks", () => {
  const w = worker();
  w.handlers.message({ data: "something else" });
  assert.equal(w.skipped.length, 0);
  w.handlers.message({ data: "update" });
  assert.equal(w.skipped.length, 1);
});
