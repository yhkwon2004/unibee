"use client";

import { useRouter } from "next/navigation";
import { useOffline } from "next/offline";
import { startTransition, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { categories } from "../../lib/contests";
import { Icon } from "./icons";
import {
  canPromptInstall, defaultPreferences, disablePush, enablePush, isIos, isStandalone, promptInstall, pushReady, pushSupported,
  readPreferences, subscribeInstall, updatePush, type Category, type PushPreferences,
} from "./push-client";

const refreshEvery = 3 * 60_000;

/**
 * 앱처럼 쓰기 위한 바탕 동작.
 * - 서비스 워커 등록(설치·오프라인 화면·푸시 수신)과 새 버전 즉시 적용
 * - 인터넷이 연결되어 있을 때만 새 공고를 주기적으로, 그리고 다시 연결된 순간 바로 반영
 * - 관심 공고가 바뀌면 알림 구독에 반영(마감 알림용)
 */
export function AppRuntime({ likes, notify }: { likes: string[]; notify: (message: string) => void }) {
  const router = useRouter();
  const offline = useOffline();
  const wasOffline = useRef(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let registration: ServiceWorkerRegistration | undefined;
    const activate = (worker: ServiceWorker | null) => worker?.postMessage({ type: "SKIP_WAITING" });
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).then((reg) => {
      registration = reg;
      activate(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const worker = reg.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) activate(worker);
        });
      });
    }).catch((error) => console.warn("Service worker registration failed.", error));
    const checkUpdate = () => { if (navigator.onLine) registration?.update().catch(() => {}); };
    window.addEventListener("online", checkUpdate);
    return () => window.removeEventListener("online", checkUpdate);
  }, []);

  // 온라인일 때만 새로 고친다. 오프라인이면 마지막으로 받은 화면을 그대로 둔다.
  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      if (!navigator.onLine) return;
      last = Date.now();
      startTransition(() => router.refresh());
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - last > 60_000) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refresh);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") refresh(); }, refreshEvery);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refresh);
      window.clearInterval(timer);
    };
  }, [router]);

  useEffect(() => {
    if (offline) {
      wasOffline.current = true;
    } else if (wasOffline.current) {
      wasOffline.current = false;
      notify("다시 연결됐어요. 최신 공고로 바꿨어요.");
    }
  }, [offline, notify]);

  // 알림을 켜 둔 경우 관심 공고 목록을 구독에 반영한다(잠깐 모아서 한 번에).
  const likesKey = likes.join(",");
  const firstLikes = useRef(true);
  useEffect(() => {
    if (firstLikes.current) { firstLikes.current = false; return; }
    const timer = window.setTimeout(() => {
      const { enabled, ...preferences } = readPreferences();
      if (enabled && navigator.onLine) updatePush(preferences, likesKey ? likesKey.split(",") : []).catch(() => {});
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [likesKey]);

  if (!offline) return null;
  return (
    <p className="offline-banner" role="status">
      <Icon name="offline" size={18} />
      오프라인이에요. 저장된 공고를 보여 드리고, 연결되면 새 공고를 바로 반영해요.
    </p>
  );
}

const noop = () => () => {};

/** 앱 설치와 알림 설정을 한곳에서. */
export function AppSheet({ open, onClose, likes, notify }: {
  open: boolean; onClose: () => void; likes: string[]; notify: (message: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const installable = useSyncExternalStore(subscribeInstall, canPromptInstall, () => false);
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const [preferences, setPreferences] = useState<PushPreferences>(defaultPreferences);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const { enabled: saved, ...rest } = readPreferences();
      setPreferences(rest);
      setPermission(pushSupported() ? Notification.permission : "unsupported");
      setEnabled(saved && pushSupported() && Notification.permission === "granted");
      dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const standalone = mounted && isStandalone();
  const ios = mounted && isIos();
  const needsInstallForPush = ios && !standalone;

  async function toggle() {
    setBusy(true);
    try {
      if (enabled) {
        await disablePush();
        setEnabled(false);
        notify("알림을 껐어요.");
        return;
      }
      const result = await enablePush(preferences, likes);
      setPermission(pushSupported() ? Notification.permission : "unsupported");
      if (result === "enabled") { setEnabled(true); notify("알림을 켰어요."); }
      else if (result === "denied") notify("알림 권한이 꺼져 있어요. 브라우저 설정에서 허용해 주세요.");
      else if (result === "not-ready") notify("알림 서버가 아직 설정되지 않았어요.");
      else notify("이 브라우저에서는 알림을 받을 수 없어요.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "알림 설정을 바꾸지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  function change(patch: Partial<PushPreferences>) {
    const next = { ...preferences, ...patch };
    setPreferences(next);
    updatePush(next, likes).catch(() => notify("설정을 저장하지 못했어요. 잠시 뒤 다시 시도해 주세요."));
  }

  async function install() {
    if (await promptInstall()) notify("홈 화면에 유니비를 설치했어요.");
  }

  const picked = new Set(preferences.categories);
  const pushBlocked = permission === "denied";
  const pushUnavailable = mounted && (!pushSupported() || !pushReady()) && !needsInstallForPush;

  return (
    <dialog ref={ref} className="sheet app-sheet" aria-labelledby="app-sheet-title" onClose={onClose}
      {...{ closedby: "any" }}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      {open && (
        <div className="app-sheet-inner">
          <div className="sheet-handle" aria-hidden="true" />
          <header className="filter-sheet-head">
            <h2 id="app-sheet-title">앱 · 알림</h2>
            <button type="button" className="icon-button" aria-label="닫기" onClick={() => ref.current?.close()}><Icon name="close" /></button>
          </header>

          <section className="app-section" aria-labelledby="install-title">
            <div className="app-section-head">
              <span className="app-section-icon"><Icon name="install" /></span>
              <div>
                <h3 id="install-title">앱으로 설치</h3>
                <p>{standalone ? "설치된 앱으로 보고 있어요." : "홈 화면에서 바로 열고, 인터넷이 끊겨도 마지막 공고를 볼 수 있어요."}</p>
              </div>
              {standalone && <span className="app-done"><Icon name="check" size={18} />설치됨</span>}
            </div>
            {!standalone && (installable ? (
              <button type="button" className="button button-filled app-wide" onClick={install}>홈 화면에 설치</button>
            ) : ios ? (
              <ol className="app-steps">
                <li>Safari 아래쪽 <strong>공유</strong> 버튼을 누르고</li>
                <li><strong>홈 화면에 추가</strong>를 고르세요.</li>
              </ol>
            ) : (
              <p className="app-hint">브라우저 메뉴(⋮)에서 <strong>앱 설치</strong> 또는 <strong>홈 화면에 추가</strong>를 눌러 주세요.</p>
            ))}
          </section>

          <section className="app-section" aria-labelledby="push-title">
            <div className="app-section-head">
              <span className="app-section-icon"><Icon name="bell" /></span>
              <div>
                <h3 id="push-title">알림</h3>
                <p>새 공고가 올라오거나 관심 공고 마감이 다가오면 알려 드려요.</p>
              </div>
              <button type="button" role="switch" className="switch" aria-checked={enabled} aria-labelledby="push-title"
                disabled={busy || needsInstallForPush || pushUnavailable || (pushBlocked && !enabled)} onClick={toggle} />
            </div>
            {needsInstallForPush && <p className="app-hint">아이폰·아이패드는 홈 화면에 설치한 앱에서 알림을 받을 수 있어요. 위 방법으로 설치한 뒤 앱에서 켜 주세요.</p>}
            {pushUnavailable && <p className="app-hint">{pushReady() ? "이 브라우저는 알림을 지원하지 않아요." : "알림 서버를 준비하고 있어요. 곧 켤 수 있어요."}</p>}
            {pushBlocked && !enabled && <p className="app-hint">알림 권한이 차단되어 있어요. 주소창 왼쪽 사이트 설정에서 알림을 허용해 주세요.</p>}

            <fieldset className="app-options" disabled={!enabled || busy}>
              <legend className="sr-only">알림 종류</legend>
              <label className="app-option">
                <span><strong>새 공고</strong><small>고른 분야에 새 공고가 올라오면</small></span>
                <input type="checkbox" className="switch" checked={preferences.newContests} onChange={(event) => change({ newContests: event.target.checked })} />
              </label>
              <label className="app-option">
                <span><strong>관심 공고 마감</strong><small>하트한 공고의 마감 전날과 당일 아침</small></span>
                <input type="checkbox" className="switch" checked={preferences.deadlines} onChange={(event) => change({ deadlines: event.target.checked })} />
              </label>
              <div className="filter-group" role="group" aria-label="알림 받을 분야">
                <span className="filter-group-label" aria-hidden="true">알림 받을 분야 <small>(고르지 않으면 전체)</small></span>
                <div className="filter-group-chips">
                  {categories.map((category) => (
                    <label key={category} className="chip">
                      <input type="checkbox" checked={picked.has(category)} disabled={!enabled || !preferences.newContests}
                        onChange={(event) => change({
                          categories: event.target.checked
                            ? [...preferences.categories, category]
                            : preferences.categories.filter((value: Category) => value !== category),
                        })} />
                      <span className="chip-check" aria-hidden="true"><Icon name="check" size={16} /></span>
                      <span className="chip-label">{category}</span>
                    </label>
                  ))}
                </div>
              </div>
            </fieldset>
          </section>
        </div>
      )}
    </dialog>
  );
}
