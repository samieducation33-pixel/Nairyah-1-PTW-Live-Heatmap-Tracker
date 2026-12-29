/*
 * Keeps the app, the CAD map and the fonts on the device, so the map opens without signal.
 * Permit data is not stored here: the app keeps the last synced permits in localStorage.
 *
 * `npm run build` fills in the two values below (scripts/precache.mjs).
 */
const VERSION = "cc3204c731d4";
const FILES = ["_next/static/R1lPySlsGVkrJrzOqmiyW/_buildManifest.js","_next/static/R1lPySlsGVkrJrzOqmiyW/_ssgManifest.js","_next/static/chunks/139.7a5a8e93a21948c1.js","_next/static/chunks/255-7fcd96ec500db316.js","_next/static/chunks/4bd1b696-c023c6e3521b1417.js","_next/static/chunks/4e0084c3.16b65824d4920aeb.js","_next/static/chunks/646.f342b7cffc01feb0.js","_next/static/chunks/730.c37ef9dd58f74be6.js","_next/static/chunks/901.f981b70539733389.js","_next/static/chunks/app/_not-found/page-82cf7d2b9ab1b1d8.js","_next/static/chunks/app/layout-8acf1406e1e630f9.js","_next/static/chunks/app/page-57a4865452c9e596.js","_next/static/chunks/framework-28b60818f5cffd83.js","_next/static/chunks/main-app-b1c509317cb119e3.js","_next/static/chunks/main-cca06dcf64188bd5.js","_next/static/chunks/pages/_app-82835f42865034fa.js","_next/static/chunks/pages/_error-013f4188946cdd04.js","_next/static/chunks/polyfills-42372ed130431b0a.js","_next/static/chunks/webpack-34e066a8053e70c6.js","_next/static/css/59f1e645741b9cba.css","_next/static/css/d42a9b01e9a09166.css","_next/static/media/ibm-plex-mono-latin-500-normal.a377777e.woff2","_next/static/media/ibm-plex-mono-latin-600-normal.96718173.woff2","_next/static/media/ibm-plex-sans-latin-400-normal.13a15bcd.woff2","_next/static/media/ibm-plex-sans-latin-500-normal.4cdcd386.woff2","_next/static/media/ibm-plex-sans-latin-600-normal.1cdb9a2c.woff2","_next/static/media/ibm-plex-sans-latin-700-normal.45cdbe8d.woff2","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","./","manifest.json"];

const CACHE = `ptw-${VERSION}`;
const HOME = new URL("./", self.location).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(new URL(file, HOME), { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("ptw-") && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/** Newest page when there is signal, the saved one after four seconds without an answer. */
async function openPage(request) {
  const saved = await caches.match(HOME);
  try {
    return await fetch(request, saved ? { signal: AbortSignal.timeout(4000) } : undefined);
  } catch (error) {
    if (saved) return saved;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // Permits must always be live, so Google Sheets and the live program are left alone.
  if (request.method !== "GET" || !request.url.startsWith(HOME) || request.url.startsWith(`${HOME}live/`)) return;
  if (request.mode === "navigate") {
    event.respondWith(openPage(request));
    return;
  }
  event.respondWith(caches.match(request, { ignoreSearch: true }).then((saved) => saved ?? fetch(request)));
});
