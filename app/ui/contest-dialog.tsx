"use client";

import { useEffect, useRef } from "react";
import { isWonkwang, showDate, type Contest } from "../../lib/contests";
import { deadlineIcs, googleCalendarUrl } from "../../lib/ics";
import { LikeButton, WonkwangMark } from "./contest-card";
import { Icon } from "./icons";
import { deadlineInfo } from "./model";
import { Poster } from "./poster";

/**
 * 공고 상세. 네이티브 <dialog>(showModal)로 초점 가두기·Esc 닫기·배경 비활성화를 브라우저에 맡기고,
 * 좁은 화면에서는 아래에서 올라오는 시트로 보인다. 열고 닫는 움직임은 CSS @starting-style로 그린다.
 */
export function ContestDialog({ item, now, liked, onToggleLike, onClose, notify }: {
  item: Contest | undefined; now: Date; liked: boolean;
  onToggleLike: (id: string) => void; onClose: () => void; notify: (message: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (item && !dialog.open) dialog.showModal();
    if (!item && dialog.open) dialog.close();
  }, [item]);

  async function share(contest: Contest) {
    const url = `${window.location.origin}/?c=${encodeURIComponent(contest.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: contest.title, text: `${contest.organizer} · 마감 ${showDate(contest.endsAt)}`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      notify("공고 링크를 복사했어요.");
    } catch (error) {
      if ((error as DOMException)?.name !== "AbortError") notify("링크를 공유하지 못했어요.");
    }
  }

  function downloadIcs(contest: Contest) {
    const blob = new Blob([deadlineIcs(contest)], { type: "text/calendar;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${contest.id}.ics`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    notify("캘린더 파일을 내려받았어요.");
  }

  const deadline = item ? deadlineInfo(item, now) : undefined;

  return (
    <dialog ref={ref} className="sheet" aria-labelledby="sheet-title" onClose={onClose}
      {...{ closedby: "any" }}
      onClick={(event) => {
        // closedby를 모르는 브라우저에서도 바깥(배경)을 누르면 닫는다.
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}>
      {item && deadline && (
        <div className="sheet-inner">
          <div className="sheet-handle" aria-hidden="true" />
          <button type="button" className="icon-button sheet-close" aria-label="닫기" autoFocus
            onClick={() => ref.current?.close()}>
            <Icon name="close" />
          </button>
          <div className="sheet-media">
            <Poster key={item.posterUrl} item={item} variant="hero" />
            {item.posterUrl && (
              <a className="text-link" href={item.posterUrl} target="_blank" rel="noopener noreferrer">
                포스터 원본 <Icon name="open" size={16} />
              </a>
            )}
          </div>
          <div className="sheet-content">
            <div className="card-tags">
              <span className={`badge badge-${deadline.tone}`}>{deadline.label}</span>
              <span className="tag">{item.category}</span>
              {isWonkwang(item) && <WonkwangMark />}
            </div>
            <h2 id="sheet-title" className="sheet-title">{item.title}</h2>
            <p className="sheet-org">{item.organizer}</p>

            <div className="sheet-actions">
              <a className="button button-filled" href={item.applyUrl ?? item.url} target="_blank" rel="noopener noreferrer">
                {item.applyUrl ? "신청하기" : "공고 원문 보기"} <Icon name="open" size={18} />
              </a>
              <LikeButton item={item} liked={liked} onToggle={onToggleLike} variant="tonal" />
              <button type="button" className="icon-button tonal" aria-label="공유하기" title="공유하기" onClick={() => share(item)}>
                <Icon name="share" />
              </button>
            </div>

            <dl className="facts">
              <div><dt>접수 기간</dt><dd>{item.startsAt ? showDate(item.startsAt) : "시작일 확인 필요"} ~ {showDate(item.endsAt)} <small>한국시간</small></dd></div>
              <div><dt>참가 대상</dt><dd>
                {item.audiences.length > 0 && <span className="facts-chips">{item.audiences.map((name) => <span key={name} className="tag tag-outline">{name}</span>)}</span>}
                {item.eligibility ?? "원문에서 참가 조건을 확인하세요."}
              </dd></div>
              <div><dt>공고일</dt><dd>{item.publishedOn ? showDate(item.publishedOn) : "확인 필요"}</dd></div>
            </dl>

            {item.summary && <section className="sheet-section"><h3>공고 내용</h3><p>{item.summary}</p></section>}
            {item.note && <section className="sheet-section sheet-note"><h3>추가 안내</h3><p>{item.note}</p></section>}

            <section className="sheet-section">
              <h3>링크와 자료</h3>
              <ul className="resource-list">
                <li><a href={item.url} target="_blank" rel="noopener noreferrer"><Icon name="open" size={18} />공고 원문</a></li>
                {item.applyUrl && <li><a href={item.applyUrl} target="_blank" rel="noopener noreferrer"><Icon name="open" size={18} />신청 페이지</a></li>}
                {item.attachments.map((file) => (
                  <li key={file.url}><a href={file.url} target="_blank" rel="noopener noreferrer"><Icon name="download" size={18} />{file.label}</a></li>
                ))}
              </ul>
            </section>

            {deadline.status !== "마감" && (
              <section className="sheet-section">
                <h3>마감일 챙기기</h3>
                <div className="sheet-calendar">
                  <a className="button button-outlined" href={googleCalendarUrl(item)} target="_blank" rel="noopener noreferrer">
                    <Icon name="event" size={18} />Google 캘린더에 추가
                  </a>
                  <button type="button" className="button button-outlined" onClick={() => downloadIcs(item)}>
                    <Icon name="download" size={18} />.ics 내려받기
                  </button>
                </div>
              </section>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
