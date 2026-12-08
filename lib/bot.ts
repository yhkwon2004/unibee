import {
  categories as categoryNames,
  contestStatus,
  daysUntil,
  deadlineTime,
  isEducation,
  showDate,
  type Contest,
} from "./contests";
import { siteUrl } from "./site";

/** 홈페이지 주소. 피드 메시지 맨 아래 '전체 보기' 링크로 쓴다. */
export const botHomeUrl = `${siteUrl}/`;
/** 한 번에 보낼 공고 수 기본값과 상한. */
export const botFeedDefaultLimit = 5;
export const botFeedMaxLimit = 15;

export type FeedOptions = {
  limit: number;
  /** 비어 있으면 모든 분야. */
  categories: string[];
  includeEducation: boolean;
};

export type BotFeedItem = {
  id: string;
  title: string;
  organizer: string;
  category: string;
  startsAt: string | null;
  endsAt: string;
  dDay: number;
  status: string;
  url: string;
  applyUrl: string | null;
};

export type BotFeed = {
  totalActive: number;
  items: BotFeedItem[];
  message: string;
};

export const botCategoryNames = categoryNames;

/**
 * 카카오톡 단톡방에 올릴 수 있는 한 줄짜리 글. 공고 제목·주최기관에 줄바꿈이 섞여
 * 메시지 줄이 깨지지 않도록 공백 한 칸으로 눌러 준다.
 */
function oneLine(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

export function clip(value: string, max: number) {
  const text = oneLine(value);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** 마감이 남은 공고. 마감일(한국 시간)이 오늘보다 앞서면 뺀다. 접수 예정도 함께 남긴다. */
export function activeContests<T extends Pick<Contest, "endsAt">>(contests: T[], now: Date): T[] {
  return contests.filter((item) => daysUntil(item.endsAt, now) >= 0);
}

/** 마감이 가까운 순서. 같은 날이면 마감 시각이 이른 순, 그다음 제목 순. */
export function deadlineOrder(
  a: Pick<Contest, "endsAt" | "title">,
  b: Pick<Contest, "endsAt" | "title">,
) {
  return deadlineTime(a.endsAt) - deadlineTime(b.endsAt) || a.title.localeCompare(b.title, "ko");
}

/** 분야·교육 필터를 적용한, 마감이 남은 공고 목록(마감 임박 순). */
export function feedContests<T extends Contest>(contests: T[], now: Date, options: FeedOptions): T[] {
  // '교육' 분야를 직접 고르면 교육 과정도 함께 보여 준다.
  const wantsEducation = options.includeEducation || options.categories.includes("교육");
  const picked = new Set(options.categories);
  return activeContests(contests, now)
    .filter((item) => (wantsEducation || !isEducation(item)) && (picked.size === 0 || picked.has(item.category)))
    .sort(deadlineOrder);
}

function deadlineLabel(item: BotFeedItem) {
  if (item.status === "접수 예정") return `접수 예정 · D-${item.dDay}`;
  return item.dDay === 0 ? "오늘 마감" : `D-${item.dDay}`;
}

function feedItem(item: Contest, now: Date): BotFeedItem {
  return {
    id: item.id,
    title: item.title,
    organizer: item.organizer,
    category: item.category,
    startsAt: item.startsAt ?? null,
    endsAt: item.endsAt,
    dDay: daysUntil(item.endsAt, now),
    status: contestStatus(item, now),
    url: item.url,
    applyUrl: item.applyUrl ?? null,
  };
}

/**
 * 단톡방에 그대로 붙여 넣을 메시지. 카카오톡은 마크다운을 그리지 않으므로
 * 굵게·목록 문법 없이 줄바꿈과 기호만 쓴다.
 */
export function feedMessage(items: BotFeedItem[], totalActive: number, options: FeedOptions): string {
  const lines: string[] = ["📢 [유니비] 진행 중인 공모전·대외활동"];

  if (items.length === 0) {
    lines.push("", "지금은 마감이 남은 공고가 없어요.");
  } else {
    lines.push(totalActive > items.length
      ? `진행 중 ${totalActive}건 중 마감 임박 ${items.length}건`
      : `진행 중 ${totalActive}건`);
    items.forEach((item, index) => {
      lines.push(
        "",
        `${index + 1}. ${clip(item.title, 70)}`,
        `🗓 마감 ${showDate(item.endsAt)} (${deadlineLabel(item)}) · ${clip(item.organizer, 30)}`,
        `🔗 ${item.applyUrl ?? item.url}`,
      );
    });
  }

  if (!options.includeEducation && !options.categories.includes("교육")) {
    lines.push("", "교육 과정은 '!교육' 으로 볼 수 있어요.");
  }
  lines.push("", `👉 전체 보기: ${botHomeUrl}`);
  return lines.join("\n");
}

/** API 응답에 담을 피드. 필터를 적용한 전체 건수와 잘라 낸 목록, 그 목록으로 만든 메시지를 준다. */
export function buildFeed(contests: Contest[], now: Date, options: FeedOptions): BotFeed {
  const matched = feedContests(contests, now, options);
  const items = matched.slice(0, options.limit).map((item) => feedItem(item, now));
  return { totalActive: matched.length, items, message: feedMessage(items, matched.length, options) };
}
