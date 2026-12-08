"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { likesStorageKey, parseLikeIds } from "../../lib/contests";

/**
 * 관심(좋아요) 공고 id. 서버에는 쓰지 않고 localStorage에만 둔다.
 * useSyncExternalStore로 읽어 하이드레이션이 어긋나지 않고, 다른 탭의 변경도 바로 반영한다.
 */
const listeners = new Set<() => void>();

function read() {
  try {
    return window.localStorage.getItem(likesStorageKey) ?? "";
  } catch {
    return memory;
  }
}
// 저장소를 쓸 수 없는 브라우저(사생활 보호 모드 등)에서는 이번 방문 동안만 메모리에 둔다.
let memory = "";

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === likesStorageKey || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useLikes() {
  const raw = useSyncExternalStore(subscribe, read, () => "");
  const ids = useMemo(() => parseLikeIds(raw), [raw]);
  const toggle = useCallback((id: string) => {
    const current = parseLikeIds(read());
    const next = JSON.stringify(current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
    memory = next;
    try {
      window.localStorage.setItem(likesStorageKey, next);
    } catch {
      // 메모리 값으로 계속 동작한다.
    }
    for (const listener of listeners) listener();
  }, []);
  return { ids, toggle };
}
