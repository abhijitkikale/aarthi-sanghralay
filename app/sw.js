// Saves one whole version of the app. The build fills in the two values below.
const VERSION = "__VERSION__";
const FILES = __FILES__;
// Other apps share this web address: only touch caches that start with PREFIX.
const PREFIX = "aarti-";
const CACHE = PREFIX + VERSION;

async function saveAll() {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" })));
}

async function saveAllIfCleared() {
  const cache = await caches.open(CACHE);
  if ((await cache.keys()).length < FILES.length) await saveAll();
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
    if (response.ok && FILES.some((file) => new URL(file, self.location).href === request.url)) {
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
