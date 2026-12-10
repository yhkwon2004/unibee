"use client";

import { ViewTransition, type MouseEvent } from "react";
import { schoolFilters, schoolMarks, showDate, type Contest, type SchoolId } from "../../lib/contests";
import { Icon } from "./icons";
import { brief, deadlineInfo, isFresh } from "./model";
import { Poster } from "./poster";

/**
 * 대학 주최·주관 공고 표시. 학교 로고 대신 학교 색 배지와 학사모 모양을 쓴다.
 * 학교 색은 globals.css의 .school-mark[data-school]에 둔다.
 */
export function SchoolMark({ school }: { school: SchoolId }) {
  const { name, full } = schoolFilters[school];
  return (
    <span className="school-mark" data-school={school} role="img" aria-label={`${full} 주최·주관`}>
      <Icon name="school" size={14} />
      <span aria-hidden="true">{name}</span>
    </span>
  );
}

/** 카드·상세에 붙는 학교 배지 묶음(원광대·한양대 등). */
export function SchoolMarks({ item }: { item: Pick<Contest, "organizer" | "url" | "applyUrl"> }) {
  return <>{schoolMarks(item).map((school) => <SchoolMark key={school} school={school} />)}</>;
}

export function LikeButton({ item, liked, onToggle, variant = "overlay" }: {
  item: Contest; liked: boolean; onToggle: (id: string) => void; variant?: "overlay" | "tonal" | "plain";
}) {
  const label = liked ? "관심 공고 해제" : "관심 공고로 표시";
  return (
    <button type="button" className={`like-button like-${variant}`} data-liked={liked} aria-pressed={liked}
      aria-label={`${item.title} ${label}`} title={label}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onToggle(item.id);
      }}>
      <Icon name="heart" size={variant === "plain" ? 20 : 22} />
      {variant === "tonal" && <span>{liked ? "관심 공고" : "관심 추가"}</span>}
    </button>
  );
}

/** 공고 상세 창을 여는 링크. 새 탭·주소 복사 같은 기본 동작은 그대로 두고 일반 클릭만 가로챈다. */
function openHandler(id: string, onOpen: (id: string) => void) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    onOpen(id);
  };
}

export function ContestCard({ item, now, liked, href, priority, onToggleLike, onOpen }: {
  item: Contest; now: Date; liked: boolean; href: string; priority?: boolean;
  onToggleLike: (id: string) => void; onOpen: (id: string) => void;
}) {
  const deadline = deadlineInfo(item, now);
  const text = brief(item);
  return (
    <ViewTransition name={`card-${item.id}`} enter="vt-pop-in" exit="vt-pop-out" update="vt-move" default="none">
      <article className="card" data-liked={liked} data-tone={deadline.tone} aria-labelledby={`title-${item.id}`}>
        <div className="card-media">
          <Poster item={item} variant="cover" priority={priority} />
          <div className="card-badges">
            <span className={`badge badge-${deadline.tone}`}>{deadline.label}</span>
            {isFresh(item, now) && <span className="badge badge-new"><Icon name="sparkle" size={12} />NEW</span>}
          </div>
          <LikeButton item={item} liked={liked} onToggle={onToggleLike} />
        </div>
        <div className="card-body">
          <div className="card-tags">
            <span className="tag">{item.category}</span>
            <SchoolMarks item={item} />
          </div>
          <h3 className="card-title" id={`title-${item.id}`}>
            <a className="card-link" href={href} onClick={openHandler(item.id, onOpen)}>{item.title}</a>
          </h3>
          <p className="card-org">{item.organizer}</p>
          {text && <p className="card-brief">{text}</p>}
          <div className="card-foot">
            <span className="card-audiences">{item.audiences.length ? item.audiences.join(" · ") : "대상 원문 확인"}</span>
            <time dateTime={item.endsAt}>~{showDate(item.endsAt).slice(5)}</time>
          </div>
        </div>
      </article>
    </ViewTransition>
  );
}

/** 캘린더 옆 목록용 한 줄 카드. */
export function ContestRow({ item, now, liked, href, onToggleLike, onOpen }: {
  item: Contest; now: Date; liked: boolean; href: string;
  onToggleLike: (id: string) => void; onOpen: (id: string) => void;
}) {
  const deadline = deadlineInfo(item, now);
  return (
    <article className="row-card" data-tone={deadline.tone}>
      <Poster item={item} variant="thumb" />
      <div className="row-body">
        <div className="card-tags">
          <span className="tag">{item.category}</span>
          <SchoolMarks item={item} />
        </div>
        <h3 className="row-title"><a className="card-link" href={href} onClick={openHandler(item.id, onOpen)}>{item.title}</a></h3>
        <p className="card-org">{item.organizer}</p>
        <p className="row-deadline">
          <span className={`badge badge-${deadline.tone}`}>{deadline.label}</span>
          <time dateTime={item.endsAt}>{showDate(item.endsAt)}</time>
        </p>
      </div>
      <LikeButton item={item} liked={liked} onToggle={onToggleLike} variant="plain" />
    </article>
  );
}
