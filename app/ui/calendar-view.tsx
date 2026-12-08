"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { fullDayLabel, monthLabel, monthWeeks, shiftDay, shiftMonth } from "../../lib/calendar";
import { contestStatus, deadlineTime, showDate, type Contest } from "../../lib/contests";
import { ContestRow } from "./contest-card";
import { Icon } from "./icons";
import { deadlineInfo } from "./model";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const dateSteps: Partial<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** 관심 공고의 한국시간 접수 마감일 캘린더. 방향키·Home·End·PageUp·PageDown으로 날짜를 옮긴다. */
export function CalendarView({ contests, likedTotal, now, today, sortByDeadline, likeIds, onToggleLike, hrefFor, onOpen, onBrowse }: {
  contests: Contest[]; likedTotal: number; now: Date; today: string; sortByDeadline: boolean; likeIds: string[];
  onToggleLike: (id: string) => void; hrefFor: (id: string) => string; onOpen: (id: string) => void; onBrowse: () => void;
}) {
  // 처음에는 오늘 이후 가장 가까운 관심 공고 마감일을 고른다(없으면 오늘).
  const [firstDay] = useState(() => contests.map((item) => item.endsAt.slice(0, 10)).filter((day) => day >= today).sort()[0] ?? today);
  const [selectedDay, setSelectedDay] = useState(firstDay);
  const [cursorDay, setCursorDay] = useState(firstDay);
  const gridRef = useRef<HTMLTableElement>(null);
  const moveFocus = useRef(false);

  useLayoutEffect(() => {
    if (!moveFocus.current) return;
    gridRef.current?.querySelector<HTMLButtonElement>(`button[data-day="${cursorDay}"]`)?.focus();
    moveFocus.current = false;
  }, [cursorDay]);

  if (likedTotal === 0) {
    return (
      <section className="empty-state" aria-labelledby="calendar-empty-title">
        <div className="empty-art" aria-hidden="true"><Icon name="heart" size={40} /></div>
        <h2 id="calendar-empty-title">관심 공고를 담아 보세요</h2>
        <p>갤러리에서 하트를 누른 공고만 마감일 캘린더에 모입니다. 관심 표시는 이 브라우저에만 저장됩니다.</p>
        <button type="button" className="button button-filled" onClick={onBrowse}>갤러리에서 공고 보기</button>
      </section>
    );
  }

  const month = cursorDay.slice(0, 7);
  const byDay = new Map<string, Contest[]>();
  for (const item of contests) {
    const day = item.endsAt.slice(0, 10);
    byDay.set(day, [...(byDay.get(day) ?? []), item]);
  }
  const days = [...byDay.keys()].sort();
  const thisMonth = days.filter((day) => day.startsWith(month));
  const monthCount = thisMonth.reduce((count, day) => count + (byDay.get(day)?.length ?? 0), 0);
  const selected = byDay.get(selectedDay) ?? [];
  const dayContests = sortByDeadline ? [...selected].sort((a, b) => deadlineTime(a.endsAt) - deadlineTime(b.endsAt)) : selected;
  const suggestedDay = thisMonth[0] ?? days.find((day) => day >= today) ?? days[0];
  const soon = contests.filter((item) => contestStatus(item, now) === "접수 중")
    .sort((a, b) => deadlineTime(a.endsAt) - deadlineTime(b.endsAt)).slice(0, 4);

  function selectDay(day: string) {
    setSelectedDay(day);
    setCursorDay(day);
  }

  function goToMonth(amount: number) {
    const next = shiftMonth(cursorDay, amount);
    selectDay(days.find((day) => day.slice(0, 7) === next.slice(0, 7)) ?? next);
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
    <div className="calendar-layout">
      <section className="surface calendar" aria-labelledby="month-heading">
        <div className="calendar-toolbar">
          <div>
            <h2 id="month-heading" aria-live="polite">{monthLabel(cursorDay)}</h2>
            <p className="calendar-sub" aria-live="polite">이 달의 마감 <strong>{monthCount}건</strong> · 관심 {likedTotal}건</p>
          </div>
          <div className="month-controls" role="group" aria-label="월 이동">
            <button className="button button-outlined button-small" type="button" onClick={() => selectDay(today)}>오늘</button>
            <button className="icon-button" type="button" aria-label="이전 달" onClick={() => goToMonth(-1)}><Icon name="chevronLeft" /></button>
            <button className="icon-button" type="button" aria-label="다음 달" onClick={() => goToMonth(1)}><Icon name="chevronRight" /></button>
          </div>
        </div>
        <p className="sr-only" id="calendar-help">
          한국시간 접수 마감일입니다. 방향키로 날짜를, 페이지 위와 아래 키로 달을 이동합니다. 엔터나 스페이스로 날짜를 선택합니다.
        </p>
        <table className="calendar-grid" ref={gridRef} role="grid" aria-labelledby="month-heading" aria-describedby="calendar-help">
          <thead>
            <tr>{weekdays.map((day) => <th key={day} scope="col" abbr={`${day}요일`}>{day}</th>)}</tr>
          </thead>
          <tbody>
            {monthWeeks(cursorDay).map((week) => (
              <tr key={week[0]}>
                {week.map((day, column) => {
                  const number = Number(day.slice(8));
                  if (!day.startsWith(month)) return <td key={day} className="outside-day"><span aria-hidden="true">{number}</span></td>;
                  const events = byDay.get(day) ?? [];
                  const descriptionId = `day-info-${day}`;
                  return (
                    <td key={day} aria-selected={day === selectedDay} data-has-events={events.length > 0}>
                      <button type="button" className="calendar-day" data-day={day} tabIndex={day === cursorDay ? 0 : -1}
                        aria-current={day === today ? "date" : undefined} aria-describedby={descriptionId}
                        onClick={() => selectDay(day)} onKeyDown={(event) => onDayKey(event, day, column)}>
                        <span className="day-number">{number}</span>
                      </button>
                      <span className="sr-only" id={descriptionId}>{fullDayLabel(day)}, 마감 공고 {events.length}건</span>
                      {events.length > 0 && (
                        <div className="day-preview" aria-hidden="true">
                          <span className="day-count">{events.length}</span>
                          <span className="day-events">
                            {events.slice(0, 2).map((item) => (
                              <span key={item.id} className="day-event" data-closed={contestStatus(item, now) === "마감"}>{item.title}</span>
                            ))}
                          </span>
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="calendar-foot">접수 마감일 · 한국시간 기준</p>
      </section>

      <div className="calendar-side">
        <section className="surface day-panel" aria-labelledby="selected-heading">
          <header className="day-panel-head" aria-live="polite" aria-atomic="true">
            <h2 id="selected-heading">{fullDayLabel(selectedDay)}</h2>
            <p>마감 공고 <strong>{dayContests.length}건</strong></p>
          </header>
          <div className="row-list">
            {dayContests.map((item) => (
              <ContestRow key={item.id} item={item} now={now} liked={likeIds.includes(item.id)} href={hrefFor(item.id)}
                onToggleLike={onToggleLike} onOpen={onOpen} />
            ))}
            {dayContests.length === 0 && (
              <div className="row-empty">
                <p>{contests.length ? "선택한 날짜에 마감 공고가 없습니다." : "관심 공고 중 조건에 맞는 공고가 없습니다."}</p>
                {suggestedDay && (
                  <button type="button" className="button button-tonal button-small" onClick={() => selectDay(suggestedDay)}>
                    {thisMonth.length ? "이 달의 첫 마감 보기" : "가장 가까운 마감 보기"}
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        {soon.length > 0 && (
          <section className="surface soon" aria-labelledby="soon-title">
            <h2 id="soon-title">다가오는 마감</h2>
            <ol>
              {soon.map((item) => {
                const deadline = deadlineInfo(item, now);
                return (
                  <li key={item.id}>
                    <button type="button" className="soon-link" onClick={() => selectDay(item.endsAt.slice(0, 10))}>
                      <span className={`badge badge-${deadline.tone}`}>{deadline.label}</span>
                      <span className="soon-text"><strong>{item.title}</strong><small>{showDate(item.endsAt)}</small></span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        )}
      </div>
    </div>
  );
}
