"use client";

import { categories } from "../../lib/contests";

/* 브라우저 쪽 앱 설치·푸시 알림 도우미. 서버에는 구독 주소와 알림 설정만 보낸다. */

export type Category = (typeof categories)[number];
export type PushPreferences = { newContests: boolean; deadlines: boolean; categories: Category[] };
export const defaultPreferences: PushPreferences = { newContests: true, deadlines: true, categories: [] };

const preferencesKey = "unibee:push";
const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export const pushReady = () => Boolean(vapidKey);

export function pushSupported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

export function readPreferences(): PushPreferences & { enabled: boolean } {
  try {
    const saved = JSON.parse(localStorage.getItem(preferencesKey) ?? "null");
    if (saved && typeof saved === "object") {
      return {
        enabled: saved.enabled === true,
        newContests: saved.newContests !== false,
        deadlines: saved.deadlines !== false,
        categories: Array.isArray(saved.categories) ? saved.categories.filter((value: string) => (categories as readonly string[]).includes(value)) : [],
      };
    }
  } catch {
    // 저장소를 쓸 수 없으면 기본값.
  }
  return { ...defaultPreferences, enabled: false };
}

function writePreferences(value: PushPreferences & { enabled: boolean }) {
  try {
    localStorage.setItem(preferencesKey, JSON.stringify(value));
  } catch {
    // 이번 방문 동안만 유지된다.
  }
}

function keyBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

async function registration() {
  return navigator.serviceWorker.ready;
}

/** 서비스 워커가 구독 갱신(pushsubscriptionchange) 때 다시 쓸 수 있게 설정을 남긴다. */
async function rememberForWorker(preferences: PushPreferences, likes: string[]) {
  try {
    const cache = await caches.open("unibee-meta");
    await cache.put("/__push-preferences", Response.json({ ...preferences, likes, applicationServerKey: vapidKey }));
  } catch {
    // 캐시를 쓸 수 없어도 알림은 동작한다.
  }
}

async function send(subscription: PushSubscription, preferences: PushPreferences, likes: string[]) {
  const response = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ subscription: subscription.toJSON(), ...preferences, likes: likes.slice(-300) }),
  });
  if (!response.ok) throw new Error(`구독을 저장하지 못했어요 (${response.status}).`);
  await rememberForWorker(preferences, likes);
}

export type EnableResult = "enabled" | "denied" | "unsupported" | "not-ready";

/** 알림 권한을 묻고(버튼을 누른 순간에만) 구독을 서버에 저장한다. */
export async function enablePush(preferences: PushPreferences, likes: string[]): Promise<EnableResult> {
  if (!pushSupported()) return "unsupported";
  if (!pushReady()) return "not-ready";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "denied";
  const reg = await registration();
  const subscription = await reg.pushManager.getSubscription() ??
    await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) });
  await send(subscription, preferences, likes);
  writePreferences({ ...preferences, enabled: true });
  await reg.showNotification("알림을 켰어요", {
    body: preferences.newContests ? "새 공고가 올라오면 바로 알려 드릴게요." : "관심 공고 마감 전에 알려 드릴게요.",
    icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", tag: "unibee-welcome", lang: "ko",
  });
  return "enabled";
}

/** 켜 둔 구독의 설정(분야·관심 공고)만 바꾼다. 권한을 다시 묻지 않는다. */
export async function updatePush(preferences: PushPreferences, likes: string[]) {
  writePreferences({ ...preferences, enabled: readPreferences().enabled });
  if (!pushSupported() || !pushReady() || Notification.permission !== "granted" || !readPreferences().enabled) return false;
  const subscription = await (await registration()).pushManager.getSubscription();
  if (!subscription) return false;
  await send(subscription, preferences, likes);
  return true;
}

export async function disablePush() {
  const preferences = readPreferences();
  writePreferences({ ...preferences, enabled: false });
  if (!pushSupported()) return;
  const subscription = await (await registration()).pushManager.getSubscription();
  if (!subscription) return;
  await fetch("/api/push/subscribe", {
    method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: subscription.endpoint }),
  }).catch(() => {});
  await subscription.unsubscribe();
}

/* ───────────── 설치 안내(beforeinstallprompt) ───────────── */

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
let deferred: InstallEvent | null = null;
const installListeners = new Set<() => void>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as InstallEvent;
    for (const listener of installListeners) listener();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    for (const listener of installListeners) listener();
  });
}

export function subscribeInstall(listener: () => void) {
  installListeners.add(listener);
  return () => { installListeners.delete(listener); };
}
export const canPromptInstall = () => deferred !== null;

export async function promptInstall() {
  if (!deferred) return false;
  const event = deferred;
  deferred = null;
  await event.prompt();
  const { outcome } = await event.userChoice;
  for (const listener of installListeners) listener();
  return outcome === "accepted";
}
