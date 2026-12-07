"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { fullDayLabel, monthLabel, monthWeeks, shiftDay, shiftMonth } from "../lib/calendar";
import { audiences, browsableContests, categories, contestStatus, dateInKorea, daysUntil, deadlineTime, showDate, type Contest } from "../lib/contests";
import { Brand } from "./brand";

const statuses = ["전체", "접수 중", "접수 예정", "마감"] as const;
const audienceOptions = ["전체 대상", ...audiences] as const;
const categoryOptions = ["전체 분야", ...categories] as const;
const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const dateSteps: Partial<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

function deadlineLabel(item: Contest, now: Date) {
  const status = contestStatus(item, now);
  if (status !== "접수 중") return status;
  const days = daysUntil(item.endsAt, now);
  return days === 0 ? "오늘 마감" : `D-${days}`;
}

function Poster({ url, title, size = "thumb" }: { url: string; title: string; size?: "thumb" | "large" | "cover" }) {
  const [failed, setFailed] = useState(false);
  const classes = size === "thumb" ? "poster" : "poster poster-" + size;
  function inspectImage(image: HTMLImageElement | null) {
    if (!image?.complete) return;
    if (!image.naturalWidth) setFailed(true);
    else if (size === "cover" && image.naturalWidth > 1.55 * image.naturalHeight) image.dataset.wide = "true";
  }
  const poster = failed ? <span>{size === "cover" ? "포스터를 불러올 수 없습니다" : "포스터 원본 ↗"}</span> : (
    <img src={url} alt={size === "large" ? `${title} 포스터` : ""} width={size === "thumb" ? 54 : 300} height={size === "thumb" ? 72 : 390}
      ref={inspectImage} onLoad={(event) => inspectImage(event.currentTarget)}
      loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
  );
  if (size === "cover") return <div className={classes}>{poster}</div>;
  return <a className={classes} href={url} target="_blank" rel="noopener noreferrer"
    aria-label={`${title} 포스터 원본 열기`}>{poster}</a>;
}

function ContestCard({ item, now, gallery = false }: { item: Contest; now: Date; gallery?: boolean }) {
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
      {!gallery && item.posterUrl && <Poster key={item.posterUrl} title={item.title} url={item.posterUrl} />}
      <div className="card-copy">
        <div className="card-meta">
          <span className="category">{item.category}</span>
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
    <article id={item.id} className={gallery ? "contest gallery-card" : "contest"}>
      {gallery ? (
        <div className="gallery-main">
          <div className="gallery-cover">
            {item.posterUrl ? <Poster key={item.posterUrl} title={item.title} url={item.posterUrl} size="cover" /> : (
              <div className="gallery-unavailable"><span className="image-symbol" aria-hidden="true" />포스터 미등록</div>
            )}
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
        <a className="original" href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`${item.title} ${label}`}>{label} <span aria-hidden="true">↗</span></a>
      </div>}
      <details className="contest-details">
        <summary>공고 상세</summary>
        <div className="detail-body">
          {item.posterUrl && !gallery && <Poster key={item.posterUrl} title={item.title} url={item.posterUrl} size="large" />}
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
  const [category, setCategory] = useState<(typeof categoryOptions)[number]>("전체 분야");
  const [status, setStatus] = useState<(typeof statuses)[number]>("전체");
  const [sort, setSort] = useState("latest");
  const [gallerySort, setGallerySort] = useState("latest");
  const [selectedDay, setSelectedDay] = useState(today);
  const [cursorDay, setCursorDay] = useState(today);
  const gridRef = useRef<HTMLTableElement>(null);
  const moveFocus = useRef(false);

  useLayoutEffect(() => {
    if (moveFocus.current) {
      gridRef.current?.querySelector<HTMLButtonElement>('button[data-day="' + cursorDay + '"]')?.focus();
      moveFocus.current = false;
    }
  }, [cursorDay]);

  const term = query.normalize("NFKC").trim().toLocaleLowerCase("ko");
  // 분야 필터: '전체 분야'에서는 교육 분류와 마감 후 7일이 지난 공고를 빼고,
  // '교육'을 골랐을 때만 교육 공고가 보인다(lib/contests.ts의 순수 함수). 데이터는 지우지 않고 화면에서만 감춘다.
  const visible = browsableContests(contests, category, now).filter((item) => {
    const searchable = [item.title, item.organizer, item.category, item.eligibility, item.summary, item.note]
      .join(" ").normalize("NFKC").toLocaleLowerCase("ko");
    return searchable.includes(term) && (audience === "전체 대상" || item.audiences.includes(audience)) &&
      (status === "전체" || contestStatus(item, now) === status);
  });
  const month = cursorDay.slice(0, 7);
  const byDay = new Map<string, Contest[]>();
  for (const item of visible) {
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
  const soon = visible.filter((item) => contestStatus(item, now) === "접수 중")
    .sort((a, b) => deadlineTime(a.endsAt) - deadlineTime(b.endsAt)).slice(0, 3);
  const galleryContests = view === "gallery" && gallerySort === "deadline"
    ? [...visible].sort((a, b) =>
      Number(contestStatus(a, now) === "마감") - Number(contestStatus(b, now) === "마감") ||
      deadlineTime(a.endsAt) - deadlineTime(b.endsAt))
    : visible;
  const statusFilter = (
    <div className="status-filter" role="group" aria-label="모집 상태">
      {statuses.map((option) => (
        <button key={option} type="button" aria-pressed={status === option} onClick={() => setStatus(option)}>{option}</button>
      ))}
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
        <div className="filters">
          <div className="category-filter" role="group" aria-label="공모 분야">
            {categoryOptions.map((option) => (
              <button key={option} type="button" aria-pressed={category === option} onClick={() => setCategory(option)}>{option}</button>
            ))}
          </div>
          <div className="audience-filter" role="group" aria-label="참가 대상">
            {audienceOptions.map((option) => (
              <button key={option} type="button" aria-pressed={audience === option} onClick={() => setAudience(option)}>{option}</button>
            ))}
          </div>
        </div>
        {view === "gallery" ? (
          <section aria-labelledby="gallery-heading" className="gallery">
            <h2 className="sr-only" id="gallery-heading">공고 카드</h2>
            <div className="gallery-toolbar">
              {statusFilter}
              <label className="sort">
                <span className="sr-only">갤러리 공고 정렬</span>
                <select value={gallerySort} onChange={(event) => setGallerySort(event.target.value)}>
                  <option value="latest">신규 공고순</option>
                  <option value="deadline">마감 임박순</option>
                </select>
              </label>
            </div>
            <p className="gallery-total" aria-live="polite">공고 <strong>{galleryContests.length}건</strong></p>
            {galleryContests.length ? (
              <div className="gallery-grid">
                {galleryContests.map((item) => <ContestCard key={item.id} item={item} now={now} gallery />)}
              </div>
            ) : <div className="empty"><p>검색 조건에 맞는 공고가 없습니다.</p></div>}
          </section>
        ) : (
          <div className="board-grid">
            <section className="calendar" aria-labelledby="month-heading">
              <div className="calendar-toolbar">
                <div>
                  <h2 id="month-heading" aria-live="polite">{monthLabel(cursorDay)}</h2>
                  <p className="month-total" aria-live="polite">이 달의 공고 <strong>{monthCount}건</strong></p>
                </div>
                <div className="month-controls" role="group" aria-label="월 이동">
                  <button className="month-today" type="button" onClick={() => selectDay(today)}>오늘</button>
                  <button className="month-arrow" type="button" aria-label="이전 달" onClick={() => goToMonth(-1)}><span aria-hidden="true">‹</span></button>
                  <button className="month-arrow" type="button" aria-label="다음 달" onClick={() => goToMonth(1)}><span aria-hidden="true">›</span></button>
                </div>
              </div>
              {statusFilter}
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
                {dayContests.length > 1 && (
                  <label className="sort">
                    <span className="sr-only">선택한 날짜의 공고 정렬</span>
                    <select value={sort} onChange={(event) => setSort(event.target.value)}>
                      <option value="latest">신규 공고순</option>
                      <option value="deadline">이른 마감순</option>
                    </select>
                  </label>
                )}
                <div className="contest-list">
                  {dayContests.map((item) => <ContestCard key={item.id} item={item} now={now} />)}
                  {dayContests.length === 0 && (
                    <div className="empty">
                      <p>{visible.length ? "선택한 날짜에 마감 공고가 없습니다." : "검색 조건에 맞는 공고가 없습니다."}</p>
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
