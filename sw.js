const CACHE_NAME = "nitoprint-v4";
const SHARED_PAYLOAD_PATH = "/__shared_payload__";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./logo.png",
  "./regex-rules.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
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

async function fileToDataUrl(file) {
  if (!file || typeof file.arrayBuffer !== "function") return "";
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  const mime = file.type || "image/png";
  return `data:${mime};base64,${btoa(bin)}`;
}

async function handleShareTarget(request) {
  let title = "";
  let text = "";
  let url = "";
  let imageDataUrl = "";

  try {
    const form = await request.formData();
    title = String(form.get("title") || "");
    text = String(form.get("text") || "");
    url = String(form.get("url") || "");
    const file = form.get("image") || form.get("file") || form.get("files");
    if (file && file.size > 0) {
      imageDataUrl = await fileToDataUrl(file);
    }
  } catch (_) {}

  const cache = await caches.open(CACHE_NAME);
  await cache.put(
    SHARED_PAYLOAD_PATH,
    new Response(JSON.stringify({ title, text, url, imageDataUrl, ts: Date.now() }), {
      headers: { "Content-Type": "application/json" }
    })
  );

  return Response.redirect("./index.html?shared=1", 303);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (url.pathname.endsWith("/__shared_payload__")) {
    event.respondWith(caches.open(CACHE_NAME).then((c) => c.match(SHARED_PAYLOAD_PATH)));
    return;
  }

  if (req.method === "POST" && url.pathname.endsWith("/index.html")) {
    event.respondWith(handleShareTarget(req));
    return;
  }

  if (req.method !== "GET" || url.origin !== self.location.origin) return;

  if (url.pathname.endsWith("/regex-rules.json")) {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((resp) => {
          if (resp && resp.ok && resp.type === "basic") {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => caches.match("./index.html"));
    })
  );
});
