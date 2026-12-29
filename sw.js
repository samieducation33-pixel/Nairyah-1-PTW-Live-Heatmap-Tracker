/*
 * Keeps the app, the CAD map and the fonts on the device, so the map opens without signal.
 * Permit data is not stored here: the app keeps the last synced permits in localStorage.
 *
 * `npm run build` fills in the two values below (scripts/precache.mjs).
 */
const VERSION = "76c1cdd6f446";
const FILES = ["_next/static/N07HO9dGP41Meubkyzbuk/_buildManifest.js","_next/static/N07HO9dGP41Meubkyzbuk/_ssgManifest.js","_next/static/chunks/139.7a5a8e93a21948c1.js","_next/static/chunks/255-7fcd96ec500db316.js","_next/static/chunks/4bd1b696-c023c6e3521b1417.js","_next/static/chunks/4e0084c3.16b65824d4920aeb.js","_next/static/chunks/646.f342b7cffc01feb0.js","_next/static/chunks/802.90c91dc83302e5f2.js","_next/static/chunks/882.8f90cf85846b984a.js","_next/static/chunks/app/_not-found/page-82cf7d2b9ab1b1d8.js","_next/static/chunks/app/layout-8acf1406e1e630f9.js","_next/static/chunks/app/page-684b4ea9c17a30a6.js","_next/static/chunks/framework-28b60818f5cffd83.js","_next/static/chunks/main-app-b1c509317cb119e3.js","_next/static/chunks/main-cca06dcf64188bd5.js","_next/static/chunks/pages/_app-82835f42865034fa.js","_next/static/chunks/pages/_error-013f4188946cdd04.js","_next/static/chunks/polyfills-42372ed130431b0a.js","_next/static/chunks/webpack-dd305b486ebdaafc.js","_next/static/css/d129f6e515c39b8b.css","_next/static/css/d42a9b01e9a09166.css","_next/static/media/ibm-plex-mono-latin-500-normal.a377777e.woff2","_next/static/media/ibm-plex-mono-latin-600-normal.96718173.woff2","_next/static/media/ibm-plex-sans-latin-400-normal.13a15bcd.woff2","_next/static/media/ibm-plex-sans-latin-500-normal.4cdcd386.woff2","_next/static/media/ibm-plex-sans-latin-600-normal.1cdb9a2c.woff2","_next/static/media/ibm-plex-sans-latin-700-normal.45cdbe8d.woff2","icons/apple-touch-icon.png","icons/badge-96.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","./","manifest.json"];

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

/* ---------- Alerts for admins while the app is closed ---------- */

/** Notes that the app writes in lib/deviceAlerts.ts: the words in its language, and which beep has sounded. */
const NOTES = "permit-alerts";
const WORDS = {
  Active: "{permit} was reopened by {name}.", Suspended: "{permit} was suspended by {name}.", Closed: "{permit} was closed by {name}.", Expired: "{permit} was marked expired by {name}.",
  title: "Permit status changed", more: "{n} permit changes wait for you.", seen: "Acknowledge", show: "Open the app",
};
const note = async (name) => (await (await caches.open(NOTES)).match(`${HOME}~${name}`))?.json();
const openWindows = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

/** A window on the screen beeps itself, so the message can stay silent: one beep, not two. */
function beepsItself(window, beat) {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => resolve(data === true);
    setTimeout(resolve, 1500, false);
    window.postMessage({ type: "permit-alert", beat }, [port2]);
  });
}

async function alertUser({ beat = Date.now(), n = 1, ids = [], list = [] }) {
  const words = { ...WORDS, ...(await note("device"))?.words };
  const windows = await openWindows();
  const inApp = (await Promise.all(windows.map((window) => beepsItself(window, beat)))).includes(true);
  const quiet = inApp || ((await note("sounded"))?.beat ?? 0) >= beat;
  if (!quiet) await (await caches.open(NOTES)).put(`${HOME}~sounded`, new Response(JSON.stringify({ beat })));
  const lines = list.map(({ permitNo, to, by }) => (words[to] ?? words.title).replace("{permit}", permitNo).replace("{name}", by || "?")).reverse();
  await self.registration.showNotification(words.title, {
    body: [...lines, ...(n > lines.length ? [words.more.replace("{n}", n)] : [])].join("\n"),
    // One message that is renewed, not a pile of them.
    tag: "permit-alert", renotify: !quiet, silent: quiet, requireInteraction: true,
    icon: `${HOME}icons/icon-192.png`, badge: `${HOME}icons/badge-96.png`,
    data: { ids },
    actions: [{ action: "seen", title: words.seen }, { action: "show", title: words.show }],
  });
}

self.addEventListener("push", (event) => {
  let news = {};
  try {
    news = event.data?.json() ?? {};
  } catch {
    // Without a text there is still something to look at in the app.
  }
  event.waitUntil(alertUser(news));
});

async function openApp() {
  const [window] = await openWindows();
  if (!window) return self.clients.openWindow(HOME);
  window.postMessage({ type: "permit-alert", beat: 0 });
  return window.focus();
}

async function acknowledge(ids) {
  const { url, device } = (await note("device")) ?? {};
  try {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ do: "alerts", what: "seen", device, ids }) });
    if (!(await response.json()).ok) return openApp();
  } catch {
    return openApp();
  }
  for (const window of await openWindows()) window.postMessage({ type: "permit-alert", beat: 0 });
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(event.action === "seen" ? acknowledge(event.notification.data?.ids ?? []) : openApp());
});
