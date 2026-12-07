"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { fullDayLabel, monthLabel, monthWeeks, shiftDay, shiftMonth } from "../lib/calendar";
import { audiences, browsableContests, categories, contestStatus, dateInKorea, daysUntil, deadlineTime, isWonkwang, likedContests, likesStorageKey, parseLikeIds, posterTone, showDate, type Contest } from "../lib/contests";
import { Brand } from "./brand";

const statuses = ["전체", "접수 중", "접수 예정", "마감"] as const;
const audienceOptions = ["전체 대상", ...audiences] as const;
const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const dateSteps: Partial<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

function deadlineLabel(item: Contest, now: Date) {
  const status = contestStatus(item, now);
  if (status !== "접수 중") return status;
  const days = daysUntil(item.endsAt, now);
  return days === 0 ? "오늘 마감" : `D-${days}`;
}

function WonkwangCap() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
      <path d="M8 2.1 1.3 5.1 8 8.1l6.7-3L8 2.1Z" fill="currentColor" />
      <path d="M4.1 6.9v3.1c0 1.5 1.8 2.6 3.9 2.6s3.9-1.1 3.9-2.6V6.9" fill="none" stroke="currentColor"
        strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/** 원광대학교 주최·주관 공고 표시. 학교 로고 대신 학교 색 배지와 학사모 모양을 쓴다. */
function WonkwangMark() {
  return (
    <span className="wku-mark" role="img" aria-label="원광대학교 주최·주관">
      <WonkwangCap />
      <span aria-hidden="true">원광대</span>
    </span>
  );
}

type PosterSize = "thumb" | "large" | "cover";

/**
 * 포스터가 없거나 불러오지 못한 카드의 포스터 자리를 채운다.
 * 분야마다 다른 부드러운 색조 위에 분야 이름을 크게, '이미지 준비 중'을 작게 적어
 * 빈 칸이 아니라 정보가 있는 면으로 보이게 한다. 분야 이름은 바로 아래 카드에 이미 있으므로
 * 화면 읽기 프로그램에는 준비 상태 한 줄만 알린다(장식은 aria-hidden).
 */
function PosterFallback({ item, size, note = "포스터 이미지 준비 중" }: {
  item: Contest; size: PosterSize; note?: string;
}) {
  return (
    <div className={`poster-fallback poster-fallback-${size}`} data-tone={posterTone(item.category)}>
      {size !== "thumb" && <span className="poster-fallback-field" aria-hidden="true">분야</span>}
      <span className="poster-fallback-category" aria-hidden="true">{item.category}</span>
      {size !== "thumb" && <span className="poster-fallback-rule" aria-hidden="true" />}
      <span className={size === "thumb" ? "sr-only" : "poster-fallback-note"}>{note}</span>
    </div>
  );
}

function Poster({ item, size = "thumb" }: { item: Contest; size?: PosterSize }) {
  const [failed, setFailed] = useState(false);
  const url = item.posterUrl ?? "";
  function inspectImage(image: HTMLImageElement | null) {
    if (!image?.complete) return;
    if (!image.naturalWidth) setFailed(true);
    else if (size === "cover" && image.naturalWidth > 1.55 * image.naturalHeight) image.dataset.wide = "true";
  }
  // 깨진 주소·404·외부 차단으로 이미지를 못 읽으면 같은 자리표시자로 자연스럽게 대체한다.
  if (failed) return <PosterFallback item={item} size={size} note="포스터 이미지를 불러오지 못했습니다" />;
  const image = (
    <img src={url} alt={size === "large" ? `${item.title} 포스터` : ""} width={size === "thumb" ? 54 : 300} height={size === "thumb" ? 72 : 390}
      ref={inspectImage} onLoad={(event) => inspectImage(event.currentTarget)}
      loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
  );
  if (size === "cover") return <div className="poster poster-cover">{image}</div>;
  return <a className={size === "thumb" ? "poster" : "poster poster-large"} href={url} target="_blank" rel="noopener noreferrer"
    aria-label={`${item.title} 포스터 원본 열기`}>{image}</a>;
}

function LikeButton({ item, liked, onToggle, overlay = false }: {
  item: Contest; liked: boolean; onToggle: (id: string) => void; overlay?: boolean;
}) {
  return (
    <button
      type="button"
      className={overlay ? "like-button cover-like" : "like-button"}
      data-liked={liked}
      aria-pressed={liked}
      aria-label={liked ? "관심 공고 해제" : "관심 공고로 표시"}
      title={liked ? "관심 공고 해제" : "관심 공고로 표시"}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onToggle(item.id);
      }}
    >
      <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" focusable="false">
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>
    </button>
  );
}

function ContestCard({ item, now, gallery = false, liked = false, onToggleLike }: {
  item: Contest; now: Date; gallery?: boolean; liked?: boolean; onToggleLike: (id: string) => void;
}) {
  const status = contestStatus(item, now);
  const urgent = status === "접수 중" && daysUntil(item.endsAt, now) <= 7;
  const label = status === "접수 중" ? "원문 보기" : "공고 원문";
  const brief = item.summary ?? item.note ?? item.eligibility;
  const tone = urgent ? "urgent" : status === "접수 중" ? "active" : "neutral";
  const audienceLabels = (
    <div className="audiences" aria-label="참가 대상">
      {(item.audiences.length ? item.audiences : ["대상 확인 필요"]).map((name) => <span key={name}>{name}</span>)}
    </div>
  );
  const content = (
    <div className="card-main">
      {!gallery && (item.posterUrl
        ? <Poster key={item.posterUrl} item={item} />
        : <PosterFallback item={item} size="thumb" />)}
      <div className="card-copy">
        <div className="card-meta">
          <span className="category">{item.category}</span>
          {isWonkwang(item) && <WonkwangMark />}
          {!gallery && <span>{item.organizer}</span>}
        </div>
        <h3>{gallery ? (
          <a className="gallery-link" href={item.url} target="_blank" rel="noopener noreferrer">
            {item.title}<span className="gallery-link-arrow" aria-hidden="true"> ↗</span>
            <span className="sr-only"> 공고 원문 (새 탭)</span>
          </a>
        ) : item.title}</h3>
        {gallery && brief && <p className="gallery-brief">{brief}</p>}
        {!gallery && audienceLabels}
      </div>
    </div>
  );

  return (
    <article id={item.id} className={["contest", gallery && "gallery-card", liked && "liked"].filter(Boolean).join(" ")}>
      {gallery ? (
        <div className="gallery-main">
          <div className="gallery-cover">
            {item.posterUrl
              ? <Poster key={item.posterUrl} item={item} size="cover" />
              : <PosterFallback item={item} size="cover" />}
            <LikeButton item={item} liked={liked} onToggle={onToggleLike} overlay />
            <div className={`cover-deadline ${tone}`}>
              <span className="cover-deadline-label">{deadlineLabel(item, now)}</span>
            </div>
            <div className="cover-audiences">{audienceLabels}</div>
          </div>
          {content}
        </div>
      ) : content}
      {gallery && <div className="gallery-meta">
        <span className="gallery-organizer" title={item.organizer}>{item.organizer}</span>
        <time dateTime={item.endsAt}>마감 {showDate(item.endsAt)}</time>
      </div>}
      {!gallery && <div className="card-deadline">
        <span className={`deadline ${tone}`}>{deadlineLabel(item, now)}</span>
        <time dateTime={item.endsAt}>{showDate(item.endsAt)}</time>
      </div>}
      {!gallery && <div className="card-actions">
        <LikeButton item={item} liked={liked} onToggle={onToggleLike} />
        <a className="original" href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`${item.title} ${label}`}>{label} <span aria-hidden="true">↗</span></a>
      </div>}
      <details className="contest-details">
        <summary>공고 상세</summary>
        <div className="detail-body">
          {item.posterUrl && !gallery && <Poster key={item.posterUrl} item={item} size="large" />}
          {item.summary && <p>{item.summary}</p>}
          {item.note && <p className="contest-note"><strong>추가 안내</strong>{item.note}</p>}
          <dl>
            <div><dt>공고일</dt><dd>{item.publishedOn ? showDate(item.publishedOn) : "공개 날짜 확인 필요"}</dd></div>
            <div><dt>참가 대상</dt><dd>{item.eligibility ?? "원문에서 참가 조건 확인"}</dd></div>
            <div><dt>접수 기간</dt><dd>{item.startsAt ? showDate(item.startsAt) : "시작일 확인 필요"} ~ {showDate(item.endsAt)} (한국시간)</dd></div>
          </dl>
          {(gallery || item.attachments.length > 0 || item.applyUrl) && (
            <ul className="resources">
              {gallery && <li><a href={item.url} target="_blank" rel="noopener noreferrer">공고 원문 ↗</a></li>}
                {gallery && item.posterUrl && <li><a href={item.posterUrl} target="_blank" rel="noopener noreferrer">포스터 원본 ↗</a></li>}
              {item.applyUrl && <li><a className="apply" href={item.applyUrl} target="_blank" rel="noopener noreferrer">신청 페이지 ↗</a></li>}
              {item.attachments.map((file) => (
                <li key={file.url}><a href={file.url} target="_blank" rel="noopener noreferrer">{file.label} ↗</a></li>
              ))}
            </ul>
          )}
        </div>
      </details>
    </article>
  );
}

export function Board({ contests, nowIso, readFailed }: { contests: Contest[]; nowIso: string; readFailed: boolean }) {
  const now = new Date(nowIso);
  const today = dateInKorea(now);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"gallery" | "calendar">("gallery");
  const [audience, setAudience] = useState<(typeof audienceOptions)[number]>("전체 대상");
  // 분야는 체크박스로 여러 개를 고르고, 고른 것이 없으면 '전체 분야'로 동작한다.
  const [categoryPicks, setCategoryPicks] = useState<string[]>([]);
  const [wonkwangOnly, setWonkwangOnly] = useState(false);
  const [status, setStatus] = useState<(typeof statuses)[number]>("전체");
  const [sort, setSort] = useState("latest");
  const [selectedDay, setSelectedDay] = useState(today);
  const [cursorDay, setCursorDay] = useState(today);
  // 좋아요(관심)는 서버에 쓰지 않고 브라우저 localStorage에만 둔다.
  // 서버 렌더와 첫 클라이언트 렌더는 빈 목록으로 같게 두고, 첫 렌더 뒤에 읽어 하이드레이션 불일치를 피한다.
  const [likeIds, setLikeIds] = useState<string[]>([]);
  const gridRef = useRef<HTMLTableElement>(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    try {
      setLikeIds(parseLikeIds(window.localStorage.getItem(likesStorageKey)));
    } catch {
      setLikeIds([]);
    }
    function sync(event: StorageEvent) {
      if (event.key === likesStorageKey || event.key === null) setLikeIds(parseLikeIds(event.newValue));
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function toggleLike(id: string) {
    setLikeIds((current) => {
      const next = current.includes(id) ? current.filter((value) => value !== id) : [...current, id];
      try {
        window.localStorage.setItem(likesStorageKey, JSON.stringify(next));
      } catch {
        // 저장소를 쓸 수 없는 브라우저에서는 이번 방문 동안만 유지한다.
      }
      return next;
    });
  }

  useLayoutEffect(() => {
    if (moveFocus.current) {
      gridRef.current?.querySelector<HTMLButtonElement>('button[data-day="' + cursorDay + '"]')?.focus();
      moveFocus.current = false;
    }
  }, [cursorDay]);

  const term = query.normalize("NFKC").trim().toLocaleLowerCase("ko");
  // 분야 필터: '전체 분야'에서는 교육 분류도 포함해 마감 후 7일이 지난 공고만 빼고,
  // 분야를 고르면 그 분야만 좁혀 본다(lib/contests.ts의 순수 함수). 데이터는 지우지 않고 화면에서만 감춘다.
  const visible = browsableContests(contests, categoryPicks, now, { wonkwangOnly }).filter((item) => {
    const searchable = [item.title, item.organizer, item.category, item.eligibility, item.summary, item.note]
      .join(" ").normalize("NFKC").toLocaleLowerCase("ko");
    return searchable.includes(term) && (audience === "전체 대상" || item.audiences.includes(audience)) &&
      (status === "전체" || contestStatus(item, now) === status);
  });
  // 캘린더는 좋아요한 공고만 대상으로 삼는다(좋아요 ∩ 분야·대상·상태·검색).
  const likedAll = likedContests(contests, likeIds);
  const calendarContests = likedContests(visible, likeIds);
  const month = cursorDay.slice(0, 7);
  const byDay = new Map<string, Contest[]>();
  for (const item of calendarContests) {
    const day = item.endsAt.slice(0, 10);
    const group = byDay.get(day);
    if (group) group.push(item);
    else byDay.set(day, [item]);
  }
  const daysWithContests = [...byDay.keys()].sort();
  const thisMonth = daysWithContests.filter((day) => day.startsWith(month));
  const monthCount = thisMonth.reduce((count, day) => count + (byDay.get(day)?.length ?? 0), 0);
  const selected = byDay.get(selectedDay) ?? [];
  const dayContests = sort === "deadline"
    ? [...selected].sort((a, b) => deadlineTime(a.endsAt) - deadlineTime(b.endsAt))
    : selected;
  const suggestedDay = thisMonth[0] ?? daysWithContests.find((day) => day >= today) ?? daysWithContests[0];
  const soon = calendarContests.filter((item) => contestStatus(item, now) === "접수 중")
    .sort((a, b) => deadlineTime(a.endsAt) - deadlineTime(b.endsAt)).slice(0, 3);
  const galleryContests = view === "gallery" && sort === "deadline"
    ? [...visible].sort((a, b) =>
      Number(contestStatus(a, now) === "마감") - Number(contestStatus(b, now) === "마감") ||
      deadlineTime(a.endsAt) - deadlineTime(b.endsAt))
    : visible;
  // 분야는 체크박스로 여러 개를 고르고 '원광대'는 그 선택과 AND로 묶는다.
  // 대상·상태·정렬은 select로 남겨 툴바가 두 줄을 넘지 않게 한다. 기본값이 아닌 필터는 강조색으로 표시한다.
  const categoryCount = categoryPicks.length;
  const categoryFiltered = categoryCount > 0 || wonkwangOnly;
  function toggleCategory(value: string) {
    setCategoryPicks((current) => current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value]);
  }
  const filterBar = (
    <div className="filters" role="group" aria-label="공고 필터">
      <div className="filter-chips" role="group" aria-labelledby="category-filter-label">
        <span className="filter-field-label" id="category-filter-label">
          분야{categoryCount > 0 && <span className="filter-count">{categoryCount}개</span>}
        </span>
        {categories.map((option) => (
          <label key={option} className="chip">
            <input type="checkbox" checked={categoryPicks.includes(option)} onChange={() => toggleCategory(option)} />
            <span className="chip-label">{option}</span>
          </label>
        ))}
      </div>
      <label className="chip chip-wonkwang" title="원광대학교가 주최·주관한 공고만 봅니다">
        <input type="checkbox" checked={wonkwangOnly} onChange={(event) => setWonkwangOnly(event.target.checked)} />
        <span className="chip-label"><WonkwangCap /> 원광대</span>
      </label>
      {categoryFiltered && (
        <button type="button" className="filter-reset"
          onClick={() => { setCategoryPicks([]); setWonkwangOnly(false); }}>선택 해제</button>
      )}
      <span className="sr-only" aria-live="polite">
        {categoryCount > 0 ? `분야 ${categoryCount}개 선택` : "분야 전체"}{wonkwangOnly ? ", 원광대만 보기" : ""}
      </span>
      <label className="filter-field">
        <span className="filter-field-label">대상</span>
        <select aria-label="참가 대상" data-active={audience !== "전체 대상"}
          value={audience} onChange={(event) => setAudience(event.target.value as (typeof audienceOptions)[number])}>
          {audienceOptions.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>
      <label className="filter-field">
        <span className="filter-field-label">상태</span>
        <select aria-label="모집 상태" data-active={status !== "전체"}
          value={status} onChange={(event) => setStatus(event.target.value as (typeof statuses)[number])}>
          {statuses.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>
      <label className="filter-field">
        <span className="filter-field-label">정렬</span>
        <select aria-label="공고 정렬" value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="latest">신규 공고순</option>
          <option value="deadline">마감 임박순</option>
        </select>
      </label>
    </div>
  );

  function selectDay(day: string) {
    setSelectedDay(day);
    setCursorDay(day);
  }

  function goToMonth(amount: number) {
    const next = shiftMonth(cursorDay, amount);
    selectDay(daysWithContests.find((day) => day.slice(0, 7) === next.slice(0, 7)) ?? next);
  }

  function onDayKey(event: KeyboardEvent<HTMLButtonElement>, day: string, column: number) {
    let next: string;
    const step = dateSteps[event.key];
    if (typeof step === "number") next = shiftDay(day, step);
    else if (event.key === "Home") next = shiftDay(day, -column);
    else if (event.key === "End") next = shiftDay(day, 6 - column);
    else if (event.key === "PageUp" || event.key === "PageDown") next = shiftMonth(day, event.key === "PageUp" ? -1 : 1);
    else return;
    event.preventDefault();
    if (next !== cursorDay) {
      moveFocus.current = true;
      setCursorDay(next);
    }
  }

  return (
    <>
      <header className="site-header">
        <div className="page-width topbar">
          <Brand />
          <nav className="view-nav" aria-label="공고 보기">
            <button type="button" aria-pressed={view === "gallery"} onClick={() => setView("gallery")}>공모전</button>
            <button type="button" aria-pressed={view === "calendar"} onClick={() => setView("calendar")}>마감 캘린더</button>
          </nav>
          <div className="topbar-search" role="search" aria-label="공모전 검색">
            <label className="search-field">
              <span className="search-icon" aria-hidden="true" />
              <span className="sr-only">공고명 또는 주최기관 검색</span>
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="공고 검색" />
            </label>
          </div>
          <a className="header-action" href="/manage">공고 관리</a>
        </div>
      </header>
      <main id="listings" className="page-width board" tabIndex={-1}>
        <h1 className="board-title">{view === "gallery" ? "공모전 갤러리" : "마감 캘린더"}</h1>
        {readFailed && <p className="board-notice" role="status">최신 공고를 불러오지 못해 초기 등록 공고를 표시합니다.</p>}
        {filterBar}
        {view === "gallery" ? (
          <section aria-labelledby="gallery-heading" className="gallery">
            <h2 className="sr-only" id="gallery-heading">공고 카드</h2>
            <p className="gallery-total" aria-live="polite">
              공고 <strong>{galleryContests.length}건</strong>
              {likedAll.length > 0 && <> · 관심 <strong>{likedAll.length}건</strong></>}
            </p>
            {galleryContests.length ? (
              <div className="gallery-grid">
                {galleryContests.map((item) => (
                  <ContestCard key={item.id} item={item} now={now} gallery
                    liked={likeIds.includes(item.id)} onToggleLike={toggleLike} />
                ))}
              </div>
            ) : <div className="empty"><p>검색 조건에 맞는 공고가 없습니다.</p></div>}
          </section>
        ) : likeIds.length === 0 ? (
          <section className="calendar-empty" aria-labelledby="calendar-empty-title">
            <h2 id="calendar-empty-title">좋아요한 공고가 없어요</h2>
            <p>갤러리에서 하트를 눌러 캘린더에 담아 보세요. 좋아요한 공고만 마감일 캘린더에 모입니다.</p>
            <button type="button" className="empty-cta" onClick={() => setView("gallery")}>갤러리에서 공고 보기</button>
          </section>
        ) : (
          <div className="board-grid">
            <section className="calendar" aria-labelledby="month-heading">
              <div className="calendar-toolbar">
                <div>
                  <div className="month-heading-row">
                    <h2 id="month-heading" aria-live="polite">{monthLabel(cursorDay)}</h2>
                    <span className="likes-count">관심 {likedAll.length}건</span>
                  </div>
                  <p className="month-total" aria-live="polite">이 달의 마감 <strong>{monthCount}건</strong></p>
                </div>
                <div className="month-controls" role="group" aria-label="월 이동">
                  <button className="month-today" type="button" onClick={() => selectDay(today)}>오늘</button>
                  <button className="month-arrow" type="button" aria-label="이전 달" onClick={() => goToMonth(-1)}><span aria-hidden="true">‹</span></button>
                  <button className="month-arrow" type="button" aria-label="다음 달" onClick={() => goToMonth(1)}><span aria-hidden="true">›</span></button>
                </div>
              </div>
              <p className="sr-only" id="calendar-help">
                한국시간 접수 마감일입니다. 방향키로 날짜를, 페이지 위와 아래 키로 달을 이동합니다. 엔터나 스페이스로 날짜를 선택합니다.
              </p>
              <table className="calendar-grid" ref={gridRef} role="grid" aria-labelledby="month-heading" aria-describedby="calendar-help">
                <thead>
                  <tr>{weekdays.map((day) => <th key={day} scope="col" abbr={day + "요일"}>{day}</th>)}</tr>
                </thead>
                <tbody>
                  {monthWeeks(cursorDay).map((week) => (
                    <tr key={week[0]}>
                      {week.map((day, column) => {
                        const number = Number(day.slice(8));
                        if (!day.startsWith(month)) return <td key={day} className="outside-day"><span aria-hidden="true">{number}</span></td>;
                        const events = byDay.get(day) ?? [];
                        const descriptionId = "day-info-" + day;
                        return (
                          <td key={day} aria-selected={day === selectedDay}>
                            <button
                              type="button" className="calendar-day" data-day={day} tabIndex={day === cursorDay ? 0 : -1}
                              aria-current={day === today ? "date" : undefined}
                              aria-describedby={descriptionId}
                              onClick={() => selectDay(day)} onKeyDown={(event) => onDayKey(event, day, column)}
                            >
                              <span className="day-number">{number}</span>
                            </button>
                            <span className="sr-only" id={descriptionId}>{fullDayLabel(day)}, 마감 공고 {events.length}건</span>
                            {events.length > 0 && <div className="day-preview" aria-hidden="true">
                              <span className="day-count">{events.length}</span>
                              <span className="day-events">
                                {events.slice(0, 2).map((item) => (
                                  <span key={item.id} className={contestStatus(item, now) === "마감" ? "day-event closed" : "day-event"}>{item.title}</span>
                                ))}
                              </span>
                            </div>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="calendar-footer">
                <span>접수 마감일 · 한국시간</span>
                <a href="#selected-schedule">선택한 날짜 공고 보기 ↓</a>
              </div>
            </section>
            <div className="schedule-side">
              <section id="selected-schedule" className="selected-schedule" tabIndex={-1} aria-labelledby="selected-heading">
                <div className="schedule-heading" aria-live="polite" aria-atomic="true">
                  <h2 id="selected-heading">{fullDayLabel(selectedDay)}</h2>
                  <p>마감 공고 <strong>{dayContests.length}건</strong></p>
                </div>
                <div className="contest-list">
                  {dayContests.map((item) => (
                    <ContestCard key={item.id} item={item} now={now}
                      liked={likeIds.includes(item.id)} onToggleLike={toggleLike} />
                  ))}
                  {dayContests.length === 0 && (
                    <div className="empty">
                      <p>{calendarContests.length ? "선택한 날짜에 마감 공고가 없습니다." : "관심 공고 중 선택한 조건에 맞는 공고가 없습니다."}</p>
                      {suggestedDay && <button type="button" onClick={() => selectDay(suggestedDay)}>{thisMonth.length ? "이 달의 첫 공고 보기" : "다른 달의 공고 보기"}</button>}
                    </div>
                  )}
                </div>
              </section>
              {soon.length > 0 && (
                <section className="soon" aria-labelledby="soon-title">
                  <h2 id="soon-title">다가오는 마감</h2>
                  <ol>{soon.map((item) => (
                    <li key={item.id}>
                      <button type="button" className="soon-link" onClick={() => selectDay(item.endsAt.slice(0, 10))}>
                        <span className="soon-day">{deadlineLabel(item, now)}</span>
                        <span><strong>{item.title}</strong><small>{showDate(item.endsAt)}</small></span>
                      </button>
                    </li>
                  ))}</ol>
                </section>
              )}
            </div>
          </div>
        )}
      </main>
    </>
  );
}
