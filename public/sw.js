/* 유니비 서비스 워커
 * - 화면(HTML)은 네트워크 우선: 인터넷이 되면 항상 새 공고를 받고, 끊겼을 때만 마지막으로 본 화면을 보여 준다.
 * - 빌드 파일(/_next/static)은 파일 이름에 해시가 있어 캐시 우선.
 * - 포스터 이미지는 캐시를 먼저 보여 주고 뒤에서 새로 받는다.
 * - 푸시 알림을 받아 보여 주고, 누르면 해당 공고를 연다.
 */
const VERSION = "v1";
const STATIC = `unibee-static-${VERSION}`;
const PAGES = `unibee-pages-${VERSION}`;
const IMAGES = `unibee-images-${VERSION}`;
const META = "unibee-meta";
const KEEP = [STATIC, PAGES, IMAGES, META];
const PRECACHE = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/badge-96.png", "/unibi-bee.png"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(PAGES);
    await Promise.all(PRECACHE.map((url) => cache.add(new Request(url, { cache: "reload" })).catch(() => {})));
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (!KEEP.includes(key)) await caches.delete(key);
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (const request of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(request);
}

const offlineHtml = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>유니비 · 오프라인</title><style>body{margin:0;min-height:100dvh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#fffbf2;color:#231a0b;text-align:center;padding:24px}
img{width:72px;height:72px}h1{font-size:20px;margin:16px 0 8px}p{margin:0;color:#6b5f4b;line-height:1.6}</style>
<div><img src="/unibi-bee.png" alt=""><h1>인터넷에 연결되어 있지 않아요</h1><p>연결되면 새 공고를 바로 불러올게요.</p></div>
<script>addEventListener("online",()=>location.reload())</script></html>`;

async function networkFirstPage(event) {
  const { request } = event;
  const cache = await caches.open(PAGES);
  try {
    const response = (await event.preloadResponse) || await fetch(request);
    if (response.ok && response.type === "basic") {
      // 같은 화면이 검색 조건만 다를 때도 쓸 수 있게 경로 기준으로도 남긴다.
      const url = new URL(request.url);
      await cache.put(url.pathname, response.clone());
    }
    return response;
  } catch {
    const url = new URL(request.url);
    return (await cache.match(url.pathname)) || (await cache.match("/")) ||
      new Response(offlineHtml, { headers: { "content-type": "text/html; charset=utf-8" } });
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    await trim(STATIC, 300);
  }
  return response;
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(IMAGES);
  const hit = await cache.match(event.request);
  const refresh = fetch(event.request).then(async (response) => {
    if (response.ok) {
      await cache.put(event.request, response.clone());
      await trim(IMAGES, 120);
    }
    return response;
  });
  if (hit) {
    event.waitUntil(refresh.catch(() => {}));
    return hit;
  }
  return refresh;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // 관리 화면, API, RSC 데이터 요청은 건드리지 않는다(RSC는 Next.js가 연결이 돌아오면 다시 시도한다).
  if (url.pathname.startsWith("/manage") || url.pathname.startsWith("/api/") || request.headers.get("RSC") || url.searchParams.has("_rsc")) return;
  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(event));
  } else if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(request));
  } else if (url.pathname.startsWith("/_next/image") || url.pathname.startsWith("/posters/")) {
    event.respondWith(staleWhileRevalidate(event));
  }
});

/* ───────────── 푸시 알림 ───────────── */

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "유니비", body: event.data?.text() ?? "" }; }
  const title = data.title || "유니비";
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || "새 소식이 있어요.",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag: data.tag || "unibee",
    renotify: Boolean(data.tag),
    lang: "ko",
    data: { url: data.url || "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = windows.find((client) => new URL(client.url).origin === target.origin);
    if (open) {
      await open.focus();
      return open.navigate(target.href).catch(() => self.clients.openWindow(target.href));
    }
    return self.clients.openWindow(target.href);
  })());
});

// 브라우저가 구독을 바꾸면 저장해 둔 알림 설정으로 다시 등록한다.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil((async () => {
    const meta = await caches.open(META);
    const saved = await meta.match("/__push-preferences");
    if (!saved) return;
    const { applicationServerKey, ...preferences } = await saved.json();
    const subscription = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
    await fetch("/api/push/subscribe", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ subscription: subscription.toJSON(), ...preferences }),
    });
  })());
});
