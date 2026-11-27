/* global self, caches */
const VERSION = "tahqiqaat-v1";
const SHELL = VERSION + "-shell";
const STATIC = VERSION + "-static";
const PUBLIC = VERSION + "-public";
const PRIVATE = VERSION + "-topic-";
const OFFLINE = "/offline";
const MAX_AGE = 86400_000;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll([
    OFFLINE, "/manifest.webmanifest", "/icons/tahqiqaat-192.png",
    "/icons/tahqiqaat-512.png", "/icons/tahqiqaat-maskable.png",
  ])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((key) => key.startsWith("tahqiqaat-") && ![SHELL, STATIC, PUBLIC].includes(key) && !key.startsWith(PRIVATE))
    .map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

async function partition() {
  const value = (await self.cookieStore?.get("tq_offline").catch(() => null))?.value;
  return /^[a-f0-9]{64}$/.test(value ?? "") ? value : null;
}

async function remember(cache, url, response, limit) {
  await cache.delete(url);
  await cache.put(url, response);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((key) => cache.delete(key)));
}

async function saveTopic(url, response, owner) {
  const body = await response.text();
  const html = body.replace("</head>", "<style>form,button{display:none!important}</style></head>").replace(/<body[^>]*>/i, '$&<p role="status" style="padding:.5rem 1rem;background:#0b5d3f;color:white">অফলাইনে সংরক্ষিত আলোচনা</p>');
  if (await partition() !== owner) return;
  const cache = await caches.open(PRIVATE + owner);
  await remember(cache, url, new Response(html, { headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": "script-src 'none'; form-action 'none'; object-src 'none'; base-uri 'none'",
    "X-Tahqiqaat-Saved": String(Date.now()),
  } }), 12);
}

async function navigate(request, url, topic, finalDoc) {
  let response;
  try {
    response = await fetch(request, { cache: "no-store" });
  } catch {
    const owner = topic ? await partition() : null;
    if (owner) {
      const snapshot = await (await caches.open(PRIVATE + owner)).match(url);
      if (snapshot && Date.now() - Number(snapshot.headers.get("X-Tahqiqaat-Saved")) < MAX_AGE) return snapshot;
    }
    if (finalDoc) {
      const saved = await (await caches.open(PUBLIC)).match(url, { ignoreVary: true });
      if (saved) return saved;
    }
    return (await (await caches.open(SHELL)).match(OFFLINE)) ?? Response.error();
  }

  if (topic || url.pathname === "/") {
    const owner = await partition();
    const obsolete = (await caches.keys()).filter((key) => key.startsWith(PRIVATE) && key !== PRIVATE + owner);
    await Promise.all(obsolete.map((key) => caches.delete(key))).catch(() => {});
    if (topic && owner) {
      const verified = response.headers.get("X-Tahqiqaat-Offline");
      if (response.ok && verified === owner && response.headers.get("Content-Type")?.includes("text/html"))
        await saveTopic(url, response.clone(), owner).catch(() => {});
      else if (response.type === "opaqueredirect" || response.status < 500)
        await (await caches.open(PRIVATE + owner)).delete(url).catch(() => {});
    }
  }
  if (finalDoc && response.ok && response.headers.get("Content-Type")?.includes("text/html"))
    await remember(await caches.open(PUBLIC), url, response.clone(), 20).catch(() => {});
  return response;
}

self.addEventListener("message", (event) => {
  const path = event.data?.path;
  if (typeof path !== "string" || !/^\/t\/[a-f0-9-]{36}$/.test(path)) return;
  const url = new URL(path, self.location.origin);
  event.waitUntil(navigate(new Request(url, { redirect: "manual" }), url, true, false).catch(() => {}));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    const topic = !url.search && /^\/t\/[a-f0-9-]{36}$/.test(url.pathname);
    const finalDoc = /^\/f\/[a-f0-9-]{36}$/.test(url.pathname) && /^(?:\?v=[1-9]\d*)?$/.test(url.search);
    if (topic || finalDoc || url.pathname === "/") event.respondWith(navigate(request, url, topic, finalDoc));
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    const cache = caches.open(STATIC);
    const fresh = fetch(request).then(async (response) => {
      if (response.ok) await (await cache).put(request, response.clone()).catch(() => {});
      return response;
    });
    event.waitUntil(fresh.catch(() => {}));
    event.respondWith(cache.then((store) => store.match(request)).then((cached) => cached ?? fresh));
  }
});
