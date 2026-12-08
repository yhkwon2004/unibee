import { contestStatus, daysUntil, type Contest } from "../../lib/contests";

export type Tone = "urgent" | "active" | "upcoming" | "closed";

export function deadlineInfo(item: Contest, now: Date): { label: string; tone: Tone; status: string } {
  const status = contestStatus(item, now);
  if (status === "마감") return { label: "마감", tone: "closed", status };
  const days = daysUntil(item.endsAt, now);
  if (status === "접수 예정") return { label: "접수 예정", tone: "upcoming", status };
  return { label: days === 0 ? "오늘 마감" : `D-${days}`, tone: days <= 7 ? "urgent" : "active", status };
}

/** 공고일(없으면 접수 시작일)이 최근 3일 안이면 새 공고로 표시한다. */
export function isFresh(item: Contest, now: Date) {
  const day = item.publishedOn ?? item.startsAt?.slice(0, 10);
  if (!day) return false;
  const age = -daysUntil(day, now);
  return age >= 0 && age <= 3;
}

export function brief(item: Contest) {
  return item.summary ?? item.note ?? item.eligibility;
}
