"use client";

import Image from "next/image";
import { startTransition, useCallback, useEffect, useMemo, useRef, useState, ViewTransition } from "react";
import { browsableContests, categories, contestStatus, dateInKorea, daysUntil, deadlineTime, latestFirst, likedContests, type Contest } from "../lib/contests";
import { boardSearch, defaultBoardState, dueDays, type BoardState } from "../lib/filters";
import { Brand } from "./brand";
import { AppRuntime, AppSheet } from "./ui/app-runtime";
import { CalendarView } from "./ui/calendar-view";
import { ContestCard } from "./ui/contest-card";
import { ContestDialog } from "./ui/contest-dialog";
import { ActiveFilters, FilterSheet, SortSelect, Toolbar } from "./ui/filters";
import { SiteFooter } from "./ui/footer";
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
  const [sheetOpen, setSheetOpen] = useState(false);
  const [appOpen, setAppOpen] = useState(false);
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
  const go = useCallback((patch: Partial<BoardState>) => {
    update(patch);
    document.getElementById("listings")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [update]);
  const open = useCallback((id: string) => setState((current) => ({ ...current, contest: id })), []);
  const close = useCallback(() => setState((current) => (current.contest ? { ...current, contest: null } : current)), []);
  const notify = useCallback((message: string) => setToast({ id: Date.now(), message }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  // 연결된 상태에서 새로 받은 목록에 처음 보는 공고가 있으면 알려 준다.
  const knownIds = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = contests.map((item) => item.id);
    const known = knownIds.current;
    knownIds.current = new Set(ids);
    if (!known) return;
    const added = ids.filter((id) => !known.has(id)).length;
    if (added) notify(`새 공고 ${added}건이 올라왔어요.`);
  }, [contests, notify]);

  const hrefFor = (id: string) => boardSearch({ ...state, contest: id }) || "/";

  // 마감 후 7일이 지난 공고는 화면에서만 감춘다(데이터는 그대로 둔다).
  const listed = useMemo(() => browsableContests(contests, [], now), [contests, now]);
  const term = normalize(state.q);
  const visible = browsableContests(contests, state.categories, now, { wonkwangOnly: state.wonkwang }).filter((item) => {
    if (state.liked && !likeIds.includes(item.id)) return false;
    if (state.audience !== "전체 대상" && !item.audiences.includes(state.audience)) return false;
    const status = contestStatus(item, now);
    if (state.status !== "전체" && status !== state.status) return false;
    if (state.due !== "all") {
      const days = daysUntil(item.endsAt, now);
      if (status === "마감" || days < 0 || days > dueDays[state.due]) return false;
    }
    if (!term) return true;
    return normalize([item.title, item.organizer, item.category, item.eligibility, item.summary, item.note, ...item.audiences].join(" ")).includes(term);
  });
  // 기본 '새로 올린 순'은 서버가 준 순서(공고일 최신, 같은 날은 올린 순)를 그대로 쓴다.
  const sorted = state.sort === "deadline"
    ? [...visible].sort((a, b) =>
      Number(contestStatus(a, now) === "마감") - Number(contestStatus(b, now) === "마감") ||
      deadlineTime(a.endsAt) - deadlineTime(b.endsAt))
    : state.sort === "latest" ? [...visible].sort(latestFirst) : visible;

  const categoryCounts = Object.fromEntries(categories.map((category) => [category, listed.filter((item) => item.category === category).length]));
  const openNow = listed.filter((item) => contestStatus(item, now) === "접수 중");
  const stats = {
    open: openNow.length,
    week: openNow.filter((item) => daysUntil(item.endsAt, now) <= 7).length,
    fresh: listed.filter((item) => isFresh(item, now)).length,
    liked: likedContests(contests, likeIds).length,
  };
  const selected = state.contest ? contests.find((item) => item.id === state.contest) : undefined;
  const filterProps = { state, onChange: update, categoryCounts, likeCount: stats.liked };
  const galleryTab = state.view === "gallery" && !state.liked;
  const likedTab = state.view === "gallery" && state.liked;

  return (
    <>
      <header className="app-bar">
        <div className="app-bar-inner page">
          <Brand />
          <div className="segmented" role="tablist" aria-label="공고 보기">
            <button type="button" role="tab" aria-selected={state.view === "gallery"} onClick={() => update({ view: "gallery" })}>
              <Icon name="grid" size={18} />공모전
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
          <button type="button" className="icon-button app-bar-manage" onClick={() => setAppOpen(true)}
            aria-haspopup="dialog" aria-label="앱 설치 · 알림 설정" title="앱 설치 · 알림">
            <Icon name="bell" />
          </button>
        </div>
      </header>

      <main className="page main">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">{state.view === "gallery" ? <>공모전,<br />한눈에.</> : "관심 공고 마감 캘린더"}</h1>
            <p className="hero-sub">대학생·대학원생·일반인 공모전을 매일 모아 둡니다.<br />하트로 담고, 마감은 알림으로 받으세요.</p>
          </div>
          <Image className="hero-bee" src="/unibi-bee.png" width={120} height={120} alt="" priority />
          <ul className="stats" aria-label="공고 요약">
            <li><button type="button" className="stat" onClick={() => go({ view: "gallery", status: "접수 중", due: "all", sort: "uploaded" })}>
              <strong>{stats.open}</strong><span>접수 중</span></button></li>
            <li><button type="button" className="stat stat-urgent" onClick={() => go({ view: "gallery", status: "접수 중", due: "week", sort: "deadline" })}>
              <strong>{stats.week}</strong><span>7일 내 마감</span></button></li>
            <li><button type="button" className="stat" onClick={() => go({ view: "gallery", status: "전체", due: "all", sort: "uploaded" })}>
              <strong>{stats.fresh}</strong><span>새 공고</span></button></li>
            <li><button type="button" className="stat stat-liked" onClick={() => go({ view: "calendar" })}>
              <strong>{stats.liked}</strong><span>관심</span></button></li>
          </ul>
        </section>

        {readFailed && <p className="notice" role="status">최신 공고를 불러오지 못해 초기 등록 공고를 표시합니다.</p>}

        <div id="listings" className="listings-anchor" tabIndex={-1} />
        <Toolbar {...filterProps} onOpenSheet={() => setSheetOpen(true)} />
        <ActiveFilters state={state} onChange={update} />

        <ViewTransition key={state.view} enter="vt-slide-up" exit="vt-fade-out" default="none">
          {state.view === "gallery" ? (
            <section aria-labelledby="results-heading" className="results">
              <div className="results-head">
                <h2 id="results-heading" aria-live="polite">공고 <strong>{sorted.length}</strong>건</h2>
                <SortSelect value={state.sort} onChange={(sort) => update({ sort })} />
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
                  <div className="empty-art" aria-hidden="true"><Icon name={state.liked ? "heart" : "search"} size={34} /></div>
                  <h3>{state.liked && stats.liked === 0 ? "아직 관심 공고가 없어요" : "조건에 맞는 공고가 없어요"}</h3>
                  <p>{state.liked && stats.liked === 0 ? "공고 카드의 하트를 누르면 여기에 모여요." : "검색어를 줄이거나 필터를 지워 보세요."}</p>
                  <button type="button" className="button button-filled" onClick={() => update({ ...defaultBoardState })}>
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

      <SiteFooter year={Number(today.slice(0, 4))} />

      <nav className="bottom-nav" aria-label="주요 화면">
        <button type="button" aria-current={galleryTab ? "page" : undefined} onClick={() => go({ view: "gallery", liked: false })}>
          <span className="bottom-nav-icon"><Icon name="grid" /></span>공모전
        </button>
        <button type="button" aria-current={state.view === "calendar" ? "page" : undefined} onClick={() => go({ view: "calendar" })}>
          <span className="bottom-nav-icon"><Icon name="calendar" /></span>캘린더
        </button>
        <button type="button" aria-current={likedTab ? "page" : undefined} onClick={() => go({ view: "gallery", liked: true })}>
          <span className="bottom-nav-icon"><Icon name="heart" />{stats.liked > 0 && <span className="bottom-nav-badge">{stats.liked}</span>}</span>관심
        </button>
        <button type="button" onClick={() => { window.scrollTo({ top: 0, behavior: "smooth" }); searchRef.current?.focus({ preventScroll: true }); }}>
          <span className="bottom-nav-icon"><Icon name="search" /></span>검색
        </button>
      </nav>

      {/* 시트가 열려 있을 때는 전환 애니메이션 없이 바로 반영한다(카드 애니메이션이 시트 위에 그려지지 않게). */}
      <FilterSheet {...filterProps} onChange={(patch) => setState((current) => ({ ...current, ...patch }))} open={sheetOpen} onClose={() => setSheetOpen(false)} resultCount={sorted.length} />
      <AppSheet open={appOpen} onClose={() => setAppOpen(false)} likes={likeIds} notify={notify} />
      <AppRuntime likes={likeIds} notify={notify} />
      <ContestDialog item={selected} now={now} liked={selected ? likeIds.includes(selected.id) : false}
        onToggleLike={toggleLike} onClose={close} notify={notify} />

      <div className="toast-region" aria-live="polite" aria-atomic="true">
        {toast && <p key={toast.id} className="toast">{toast.message}</p>}
      </div>
    </>
  );
}
