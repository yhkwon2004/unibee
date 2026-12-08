"use client";

import { startTransition, useCallback, useEffect, useMemo, useRef, useState, ViewTransition } from "react";
import { browsableContests, categories, contestStatus, dateInKorea, daysUntil, deadlineTime, likedContests, type Contest } from "../lib/contests";
import { boardSearch, defaultBoardState, type BoardState } from "../lib/filters";
import { Brand } from "./brand";
import { CalendarView } from "./ui/calendar-view";
import { ContestCard } from "./ui/contest-card";
import { ContestDialog } from "./ui/contest-dialog";
import { Filters } from "./ui/filters";
import { Icon } from "./ui/icons";
import { isFresh } from "./ui/model";
import { useLikes } from "./ui/use-likes";

const normalize = (value: string) => value.normalize("NFKC").trim().toLocaleLowerCase("ko");

export function Board({ contests, nowIso, readFailed, initial }: {
  contests: Contest[]; nowIso: string; readFailed: boolean; initial: BoardState;
}) {
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const today = dateInKorea(now);
  const [state, setState] = useState<BoardState>(initial);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const { ids: likeIds, toggle: toggleLike } = useLikes();
  const searchRef = useRef<HTMLInputElement>(null);

  // 화면 상태를 주소에 담아 두면 새로 고침·공유·북마크에서 같은 화면이 열린다.
  useEffect(() => {
    const search = boardSearch(state);
    if (window.location.search !== search) window.history.replaceState(null, "", search || window.location.pathname);
  }, [state]);

  // '/' 키로 검색창에 바로 들어간다(입력 중일 때는 제외).
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (event.key !== "/" || event.metaKey || event.ctrlKey || target.closest("input, textarea, select, [contenteditable]")) return;
      event.preventDefault();
      searchRef.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** 필터·보기 전환은 트랜지션으로 감싸 <ViewTransition> 애니메이션을 탄다. */
  const update = useCallback((patch: Partial<BoardState>) => {
    startTransition(() => setState((current) => ({ ...current, ...patch })));
  }, []);
  const open = useCallback((id: string) => setState((current) => ({ ...current, contest: id })), []);
  const close = useCallback(() => setState((current) => (current.contest ? { ...current, contest: null } : current)), []);
  const notify = useCallback((message: string) => setToast({ id: Date.now(), message }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const hrefFor = (id: string) => boardSearch({ ...state, contest: id }) || "/";

  // 마감 후 7일이 지난 공고는 화면에서만 감춘다(데이터는 그대로 둔다).
  const listed = useMemo(() => browsableContests(contests, [], now), [contests, now]);
  const term = normalize(state.q);
  const visible = browsableContests(contests, state.categories, now, { wonkwangOnly: state.wonkwang }).filter((item) => {
    if (state.liked && !likeIds.includes(item.id)) return false;
    if (state.audience !== "전체 대상" && !item.audiences.includes(state.audience)) return false;
    if (state.status !== "전체" && contestStatus(item, now) !== state.status) return false;
    if (!term) return true;
    return normalize([item.title, item.organizer, item.category, item.eligibility, item.summary, item.note].join(" ")).includes(term);
  });
  const sorted = state.sort === "deadline"
    ? [...visible].sort((a, b) =>
      Number(contestStatus(a, now) === "마감") - Number(contestStatus(b, now) === "마감") ||
      deadlineTime(a.endsAt) - deadlineTime(b.endsAt))
    : visible;

  const categoryCounts = Object.fromEntries(categories.map((category) => [category, listed.filter((item) => item.category === category).length]));
  const open7 = listed.filter((item) => contestStatus(item, now) === "접수 중");
  const stats = {
    open: open7.length,
    week: open7.filter((item) => daysUntil(item.endsAt, now) <= 7).length,
    fresh: listed.filter((item) => isFresh(item, now)).length,
    liked: likedContests(contests, likeIds).length,
  };
  const selected = state.contest ? contests.find((item) => item.id === state.contest) : undefined;

  return (
    <>
      <header className="app-bar">
        <div className="app-bar-inner page">
          <Brand />
          <div className="segmented" role="tablist" aria-label="공고 보기">
            <button type="button" role="tab" aria-selected={state.view === "gallery"} onClick={() => update({ view: "gallery" })}>
              <Icon name="grid" size={18} />갤러리
            </button>
            <button type="button" role="tab" aria-selected={state.view === "calendar"} onClick={() => update({ view: "calendar" })}>
              <Icon name="calendar" size={18} />마감 캘린더
            </button>
          </div>
          <search className="search">
            <label className="search-field">
              <Icon name="search" />
              <span className="sr-only">공고명, 주최기관, 내용 검색</span>
              <input ref={searchRef} type="search" value={state.q} enterKeyHint="search" autoComplete="off"
                placeholder="공모전, 주최기관 검색" maxLength={80}
                onChange={(event) => setState((current) => ({ ...current, q: event.target.value }))} />
              <kbd aria-hidden="true">/</kbd>
            </label>
          </search>
          <a className="icon-button app-bar-manage" href="/manage" aria-label="공고 관리" title="공고 관리">
            <Icon name="settings" />
          </a>
        </div>
      </header>

      <main id="listings" className="page main" tabIndex={-1}>
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow"><Icon name="bolt" size={16} />매일 업데이트되는 공모전 큐레이션</p>
            <h1 id="hero-title">{state.view === "gallery" ? "지금 도전할 공모전을 찾아보세요" : "관심 공고 마감 캘린더"}</h1>
            <p className="hero-sub">대학생 · 대학원생 · 일반인이 참여할 수 있는 공모전과 교육을 모았어요. 하트로 담고 마감일을 놓치지 마세요.</p>
          </div>
          <ul className="stats" aria-label="공고 요약">
            <li><button type="button" className="stat" onClick={() => update({ view: "gallery", status: "접수 중", sort: "latest" })}>
              <strong>{stats.open}</strong><span>접수 중</span></button></li>
            <li><button type="button" className="stat stat-urgent" onClick={() => update({ view: "gallery", status: "접수 중", sort: "deadline" })}>
              <strong>{stats.week}</strong><span>7일 내 마감</span></button></li>
            <li><button type="button" className="stat" onClick={() => update({ view: "gallery", sort: "latest", status: "전체" })}>
              <strong>{stats.fresh}</strong><span>새로 올라옴</span></button></li>
            <li><button type="button" className="stat stat-liked" onClick={() => update({ view: "calendar" })}>
              <strong>{stats.liked}</strong><span>관심 공고</span></button></li>
          </ul>
        </section>

        {readFailed && <p className="notice" role="status">최신 공고를 불러오지 못해 초기 등록 공고를 표시합니다.</p>}

        <Filters state={state} onChange={update} categoryCounts={categoryCounts} likeCount={stats.liked} />

        <ViewTransition key={state.view} enter="vt-slide-up" exit="vt-fade-out" default="none">
          {state.view === "gallery" ? (
            <section aria-labelledby="results-heading" className="results">
              <div className="results-head">
                <h2 id="results-heading" aria-live="polite">공고 <strong>{sorted.length}</strong>건</h2>
                {state.q && <p className="results-query">‘{state.q}’ 검색 결과</p>}
              </div>
              {sorted.length ? (
                <ul className="card-grid" role="list">
                  {sorted.map((item, index) => (
                    <li key={item.id}>
                      <ContestCard item={item} now={now} liked={likeIds.includes(item.id)} href={hrefFor(item.id)}
                        priority={index < 4} onToggleLike={toggleLike} onOpen={open} />
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="empty-state">
                  <div className="empty-art" aria-hidden="true"><Icon name="search" size={40} /></div>
                  <h3>조건에 맞는 공고가 없어요</h3>
                  <p>검색어를 줄이거나 필터를 초기화해 보세요.</p>
                  <button type="button" className="button button-tonal" onClick={() => update({ ...defaultBoardState })}>
                    전체 공고 보기
                  </button>
                </div>
              )}
            </section>
          ) : (
            <CalendarView key={stats.liked > 0 ? "liked" : "empty"} contests={likedContests(visible, likeIds)} likedTotal={stats.liked} now={now} today={today}
              sortByDeadline={state.sort === "deadline"} likeIds={likeIds} onToggleLike={toggleLike}
              hrefFor={hrefFor} onOpen={open} onBrowse={() => update({ view: "gallery" })} />
          )}
        </ViewTransition>
      </main>

      <footer className="site-footer">
        <div className="page footer-inner">
          <p>유니비는 공개된 공모전 공고를 모아 보여 줍니다. 접수 조건과 일정은 반드시 주최기관 원문에서 확인하세요.</p>
          <nav aria-label="바로가기">
            <a href="/manage">공고 관리</a>
            <a href="/llms.txt">AI 에이전트 안내(llms.txt)</a>
            <a href="/api/bot/feed">카톡 봇 피드</a>
          </nav>
        </div>
      </footer>

      <ContestDialog item={selected} now={now} liked={selected ? likeIds.includes(selected.id) : false}
        onToggleLike={toggleLike} onClose={close} notify={notify} />

      <div className="toast-region" aria-live="polite" aria-atomic="true">
        {toast && <p key={toast.id} className="toast">{toast.message}</p>}
      </div>
    </>
  );
}
