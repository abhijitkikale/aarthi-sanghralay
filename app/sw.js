// Saves one whole version of the app. The build fills in the two values below.
const VERSION = "__VERSION__";
const FILES = __FILES__;
// Other apps share this web address: only touch caches that start with PREFIX.
const PREFIX = "aarti-";
const CACHE = PREFIX + VERSION;

// The host may still hold an older copy of a file; only this version's bytes are saved.
async function matches(response, file) {
  if (!response.ok) return false;
  const digest = await crypto.subtle.digest("SHA-256", await response.clone().arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("") === FILES[file];
}

async function saveAll() {
  const cache = await caches.open(CACHE);
  const fetched = await Promise.all(Object.keys(FILES).map(async (file) => {
    const request = new Request(file, { cache: "reload" });
    const response = await fetch(request);
    if (!(await matches(response, file))) throw new Error(`not this version: ${file}`);
    return [request, response];
  }));
  for (const [request, response] of fetched) await cache.put(request, response);
}

async function saveAllIfCleared() {
  const cache = await caches.open(CACHE);
  if ((await cache.keys()).length < Object.keys(FILES).length) await saveAll();
}

self.addEventListener("install", (event) => event.waitUntil(saveAll()));

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  const page = request.mode === "navigate";
  if (page) event.waitUntil(saveAllIfCleared().catch(() => {}));
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(page ? "index.html" : request);
    if (saved) return saved;
    const response = await fetch(request);
    const file = Object.keys(FILES).find((f) => new URL(f, self.location).href === request.url);
    if (file && (await matches(response, file))) await cache.put(request, response.clone());
    return response;
  })());
});

// "Update now" on the page lets the downloaded version take over at once.
self.addEventListener("message", (event) => {
  if (event.data === "update") self.skipWaiting();
});
