const CACHE_NAME = "nitoprint-v3";
const ASSETS = ["./index.html", "./manifest.json", "./logo.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === "POST" && url.pathname.endsWith("/index.html")) {
    event.respondWith(handleSharePost(event.request));
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});

async function handleSharePost(request) {
  try {
    const formData = await request.formData();
    const title = formData.get("title") || "";
    const text = formData.get("text") || "";
    const sharedUrl = formData.get("url") || "";
    const file = formData.get("shared_image");

    let imageDataUrl = "";
    let fileName = "";
    if (file && typeof file.arrayBuffer === "function" && file.size > 0) {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = "";
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      imageDataUrl = `data:${file.type || "image/png"};base64,${btoa(binary)}`;
      fileName = file.name || "shared-bukti.png";
    }

    const payload = { title, text, url: sharedUrl, imageDataUrl, fileName, ts: Date.now() };
    const cache = await caches.open(CACHE_NAME);
    await cache.put("/__shared_payload__", new Response(JSON.stringify(payload), {
      headers: { "Content-Type": "application/json" }
    }));

    return Response.redirect("./index.html?shared=1", 303);
  } catch (err) {
    return Response.redirect("./index.html?share_error=1", 303);
  }
}
