const CACHE_PREFIX = "krikbuzz-live-";
const APP_CACHE_NAME = "krikbuzz-live-app-v1";
const ASSET_CACHE_NAME = "krikbuzz-live-assets-v1";

const APP_SHELL_URL = new URL("./", self.registration.scope).href;
const MANIFEST_URL = new URL(
  "manifest.webmanifest",
  self.registration.scope
).href;
const ICON_192_URL = new URL(
  "icons/icon-192.svg",
  self.registration.scope
).href;
const ICON_512_URL = new URL(
  "icons/icon-512.svg",
  self.registration.scope
).href;
const SERVICE_WORKER_PATH = new URL(
  "sw.js",
  self.registration.scope
).pathname;
const API_PATH = new URL("api/", self.registration.scope).pathname;

async function precacheAppShell() {
  const appCache = await caches.open(APP_CACHE_NAME);
  const shellResponse = await fetch(APP_SHELL_URL, { cache: "reload" });

  if (!shellResponse.ok) {
    throw new Error(`Could not precache app shell: ${shellResponse.status}`);
  }

  await appCache.put(APP_SHELL_URL, shellResponse.clone());

  const html = await shellResponse.text();
  const urlsToCache = new Set([
    MANIFEST_URL,
    ICON_192_URL,
    ICON_512_URL,
  ]);

  // Vite's built index.html contains the hashed JavaScript and CSS asset paths.
  const assetPattern = /(?:src|href)=["']([^"']+)["']/gi;

  for (const match of html.matchAll(assetPattern)) {
    try {
      const assetUrl = new URL(match[1], APP_SHELL_URL);

      if (
        assetUrl.origin === self.location.origin &&
        /\.(js|css)$/i.test(assetUrl.pathname)
      ) {
        urlsToCache.add(assetUrl.href);
      }
    } catch {
      // Ignore invalid or unsupported URLs in the HTML.
    }
  }

  await Promise.all(
    [...urlsToCache].map(async (url) => {
      try {
        const response = await fetch(url, { cache: "reload" });

        if (response.ok && response.type !== "opaque") {
          await appCache.put(url, response);
        }
      } catch (error) {
        console.warn("Could not precache app asset:", url, error.message);
      }
    })
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      await precacheAppShell();
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const currentCaches = new Set([APP_CACHE_NAME, ASSET_CACHE_NAME]);
      const cacheNames = await caches.keys();

      await Promise.all(
        cacheNames
          .filter(
            (cacheName) =>
              cacheName.startsWith(CACHE_PREFIX) &&
              !currentCaches.has(cacheName)
          )
          .map((cacheName) => caches.delete(cacheName))
      );

      await self.clients.claim();
    })()
  );
});

async function serveNavigation(request) {
  try {
    const response = await fetch(request);

    if (response.ok && response.type === "basic") {
      const appCache = await caches.open(APP_CACHE_NAME);
      await appCache.put(APP_SHELL_URL, response.clone());
    }

    return response;
  } catch {
    const cachedRoute = await caches.match(request);
    if (cachedRoute) return cachedRoute;

    const appCache = await caches.open(APP_CACHE_NAME);
    const cachedShell = await appCache.match(APP_SHELL_URL);

    if (cachedShell) return cachedShell;

    return new Response("The app shell is not available offline yet.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

async function serveStaticAsset(request) {
  const cachedAsset = await caches.match(request);
  if (cachedAsset) return cachedAsset;

  try {
    const response = await fetch(request);

    if (response.ok && response.type === "basic") {
      const assetCache = await caches.open(ASSET_CACHE_NAME);
      await assetCache.put(request, response.clone());
    }

    return response;
  } catch {
    return new Response("This asset is not available offline.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

function isViteDevelopmentRequest(url) {
  const path = url.pathname;

  return (
    path.startsWith("/@vite/") ||
    path.startsWith("/@id/") ||
    path.startsWith("/@fs/") ||
    path.startsWith("/@react-refresh") ||
    path.startsWith("/src/") ||
    path.startsWith("/node_modules/") ||
    url.searchParams.has("import")
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Do not cache the backend API, cross-origin requests, or this worker file.
  if (
    url.origin !== self.location.origin ||
    url.pathname === SERVICE_WORKER_PATH ||
    url.pathname === API_PATH.slice(0, -1) ||
    url.pathname.startsWith(API_PATH) ||
    isViteDevelopmentRequest(url)
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(serveNavigation(request));
    return;
  }

  const staticDestinations = new Set([
    "script",
    "style",
    "image",
    "font",
    "manifest",
    "worker",
  ]);

  if (staticDestinations.has(request.destination)) {
    event.respondWith(serveStaticAsset(request));
  }
});

function getSafeUrl(value) {
  try {
    const url = new URL(value || "/", self.location.origin);

    // Only allow notification clicks to open this app's own origin.
    if (url.origin !== self.location.origin) {
      return new URL("/", self.location.origin).href;
    }

    return url.href;
  } catch {
    return new URL("/", self.location.origin).href;
  }
}

// Keep the existing wicket push handler.
self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      let payload = {};

      if (event.data) {
        try {
          payload = event.data.json();
        } catch {
          payload = { body: event.data.text() };
        }
      }

      if (!payload || typeof payload !== "object") {
        payload = {};
      }

      const options = {
        body: payload.body || "A wicket has fallen.",
        tag: payload.tag || "krikbuzz-wicket",
        renotify: Boolean(payload.renotify),
        data: payload.data || {},
      };

      await self.registration.showNotification(
        payload.title || "Krikbuzz Live",
        options
      );
    })()
  );
});

// Keep the existing notification-click handler.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetUrl = getSafeUrl(event.notification.data?.url);

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      const appClient = windowClients.find((client) => {
        try {
          return new URL(client.url).origin === self.location.origin;
        } catch {
          return false;
        }
      });

      if (appClient) {
        if (typeof appClient.navigate === "function") {
          await appClient.navigate(targetUrl);
        }

        return appClient.focus();
      }

      return self.clients.openWindow(targetUrl);
    })()
  );
});