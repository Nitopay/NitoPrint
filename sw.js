const CACHE_NAME = "nitoprint-cache-v6";
const SHARED_CACHE = "nitoprint-shared";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./Logo.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME && k !== SHARED_CACHE).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  if (event.request.method === "POST" && url.searchParams.has("shared")) {
    event.respondWith((async () => {
      const formData = await event.request.formData();
      const file = formData.get("struk");
      if (file) {
        const cache = await caches.open(SHARED_CACHE);
        await cache.put("latest-shared-image", new Response(file, {
          headers: { "Content-Type": file.type || "image/png" }
        }));
      }
      return Response.redirect("./index.html?has_shared=1", 303);
    })());
    return;
  }

  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((res) => {
        if (!res || res.status !== 200 || res.type !== "basic") return res;
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return res;
      }).catch(() => cached);
    })
  );
});
