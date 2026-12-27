/**
 * FOUNDRY SECURE PWA SERVICE WORKER
 * Strictly excludes authenticated user API requests, Supabase Auth responses, and user session state from PWA caching.
 */

const CACHE_NAME = "foundry-static-v2";
const STATIC_ASSETS = [
  "/manifest.webmanifest",
  "/favicon.ico",
  "/logo.png",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
];

// Install Event - Pre-cache static UI assets only
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
  self.skipWaiting();
});

// Activate Event - Clean up stale static caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Fetch Event - Network-First for dynamic/API requests; Cache-First for static assets ONLY
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // NEVER CACHE API ENDPOINTS, SUPABASE AUTH RESPONSES, OR AUTHENTICATED HYDRATION ROUTES
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/") ||
    url.hostname.includes("supabase.co") ||
    event.request.method !== "GET"
  ) {
    return; // Pass through directly to network without caching
  }

  // Static Asset Caching
  if (
    url.pathname.match(/\.(png|jpg|jpeg|svg|gif|webp|ico|css|js|woff|woff2|ttf|eot)$/) ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(event.request).then((response) => {
          if (!response || response.status !== 200 || response.type !== "basic") {
            return response;
          }
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
          return response;
        });
      })
    );
  }
});
