const CACHE_NAME = "nitoprint-v4";
const SHARED_PAYLOAD_PATH = "/__shared_payload__";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./logo.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const asset of CORE_ASSETS) {
        try {
          await cache.add(asset);
        } catch (_) {}
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

async function blobToDataUrl(blob) {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return `data:${blob.type || "image/png"};base64,${btoa(binary)}`;
}

async function handleShareTarget(request) {
  const formData = await request.formData();
  const title = String(formData.get("title") || "");
  const text = String(formData.get("text") || "");
  const url = String(formData.get("url") || "");

  let file = formData.get("image");
  if (!file || typeof file === "string") {
    for (const [, val] of formData.entries()) {
      if (val && typeof val === "object" && "arrayBuffer" in val) {
        file = val;
        break;
      }
    }
  }

  let imageDataUrl = "";
  if (file && typeof file === "object" && file.size > 0) {
    imageDataUrl = await blobToDataUrl(file);
  }

  const cache = await caches.open(CACHE_NAME);
  const payload = JSON.stringify({ title, text, url, imageDataUrl, ts: Date.now() });
  await cache.put(
    SHARED_PAYLOAD_PATH,
    new Response(payload, { headers: { "Content-Type": "application/json" } })
  );

  return Response.redirect("./", 303);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (req.method === "POST" && url.origin === self.location.origin) {
    const scopePath = new URL("./", self.registration.scope).pathname;
    if (url.pathname === scopePath || url.pathname === `${scopePath}index.html`) {
      event.respondWith(handleShareTarget(req));
      return;
    }
  }

  if (req.method !== "GET") return;

  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && !url.pathname.endsWith(SHARED_PAYLOAD_PATH)) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match("./index.html")))
    );
  }
});
