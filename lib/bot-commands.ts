import { buildFeed, clip, deadlineOrder, botFeedMaxLimit } from "./bot";
import { categories, contestStatus, daysUntil, isEducation, showDate, type Contest } from "./contests";
import { siteUrl } from "./site";

/*
 * 단톡방 공지 봇이 쓰는 글. 봇(휴대폰 스크립트)은 받은 글을 그대로 올리기만 하고,
 * 무엇을 어떻게 알릴지는 모두 여기서 정한다. 그래서 문구를 바꿔도 휴대폰은 손댈 필요가 없다.
 */

export const botCommandPrefix = "!";
const detailUrl = (item: Pick<Contest, "id">) => `${siteUrl}/?c=${encodeURIComponent(item.id)}`;

function dLabel(item: Contest, now: Date) {
  const days = daysUntil(item.endsAt, now);
  if (contestStatus(item, now) === "접수 예정") return `접수 예정 · D-${days}`;
  return days === 0 ? "오늘 마감" : `D-${days}`;
}

function itemLines(item: Contest, now: Date, index: number) {
  return [
    `${index + 1}. ${clip(item.title, 70)}`,
    `🗓 ~${showDate(item.endsAt)} (${dLabel(item, now)}) · ${clip(item.organizer, 30)}`,
    `🔗 ${detailUrl(item)}`,
  ];
}

/** 분야 이름을 너그럽게 찾는다("데이터", "it", "디자인" → 해당 분야). */
export function matchCategory(text: string) {
  const query = text.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
  if (!query) return undefined;
  return categories.find((name) => {
    const plain = name.replace(/·/g, "").toLowerCase();
    return plain === query || name.toLowerCase() === query || name.split("·").some((part) => part.toLowerCase() === query) || plain.includes(query);
  });
}

/* ───────────── 새 공고 공지 ───────────── */

export type Announcement = { cursor: string; count: number; message: string | null };

/**
 * cursor(마지막으로 공지한 시각) 뒤에 새로 올라온 공고를 한 번에 알릴 글로 만든다.
 * cursor가 없으면 기준만 돌려준다(처음 켰을 때 기존 공고를 한꺼번에 올리지 않게).
 */
export function buildAnnouncement(
  recent: { id: string; at: string }[], contests: Contest[], now: Date, after: string | null, limit = 8,
): Announcement {
  const latest = recent.at(-1)?.at ?? now.toISOString();
  if (!after) return { cursor: latest, count: 0, message: null };
  const byId = new Map(contests.map((item) => [item.id, item]));
  const fresh = [...new Map(recent.filter((entry) => entry.at > after).map((entry) => [entry.id, entry])).values()]
    .map((entry) => byId.get(entry.id))
    .filter((item): item is Contest => Boolean(item) && daysUntil(item!.endsAt, now) >= 0)
    .sort(deadlineOrder);
  const cursor = recent.filter((entry) => entry.at > after).at(-1)?.at ?? after;
  if (!fresh.length) return { cursor, count: 0, message: null };
  const shown = fresh.slice(0, limit);
  const lines = [`🐝 [유니비] 새 공모전 ${fresh.length}건이 올라왔어요`];
  shown.forEach((item, index) => lines.push("", ...itemLines(item, now, index)));
  if (fresh.length > shown.length) lines.push("", `외 ${fresh.length - shown.length}건은 홈페이지에서 볼 수 있어요.`);
  lines.push("", `👉 전체 보기: ${siteUrl}/?sort=latest`);
  return { cursor, count: fresh.length, message: lines.join("\n") };
}

/* ───────────── 명령어 ───────────── */

export const botHelp = [
  "🐝 유니비 공모전 봇",
  "",
  "!마감 — 마감 임박 공모전",
  "!마감 데이터 — 분야별 마감 임박",
  "!새공고 — 최근 올라온 공모전",
  "!검색 키워드 — 공모전 찾기",
  "!분야 — 분야별 진행 중 건수",
  "!교육 — 교육·특강 과정",
  "",
  `👉 ${siteUrl}`,
].join("\n");

/**
 * 단톡방 글 한 줄을 받아 답글을 만든다. 봇 명령이 아니면 null.
 * recent는 새 공고 기록, contests는 공개 중인 전체 공고.
 */
export function replyToCommand(text: string, contests: Contest[], recent: { id: string; at: string }[], now: Date): string | null {
  const trimmed = text.normalize("NFKC").trim();
  if (!trimmed.startsWith(botCommandPrefix)) return null;
  const [rawCommand, ...rest] = trimmed.slice(1).trim().split(/\s+/);
  const command = (rawCommand ?? "").toLowerCase();
  const arg = rest.join(" ").trim();
  const open = contests.filter((item) => daysUntil(item.endsAt, now) >= 0);

  switch (command) {
    case "":
    case "공모전":
    case "도움말":
    case "help":
    case "유니비":
      return botHelp;

    case "마감":
    case "마감임박": {
      const category = arg ? matchCategory(arg) : undefined;
      if (arg && !category) return `'${clip(arg, 20)}' 분야를 찾지 못했어요.\n가능한 분야: ${categories.join(", ")}`;
      return buildFeed(contests, now, { limit: 5, categories: category ? [category] : [], includeEducation: false }).message;
    }

    case "교육":
      return buildFeed(contests, now, { limit: 5, categories: ["교육"], includeEducation: true }).message;

    case "새공고":
    case "신규":
    case "새": {
      const since = new Date(now.getTime() - 7 * 86_400_000).toISOString();
      const ids = new Set(recent.filter((entry) => entry.at >= since).map((entry) => entry.id));
      const fresh = open.filter((item) => ids.has(item.id) || isNew(item, now)).sort(deadlineOrder).slice(0, 8);
      if (!fresh.length) return "최근 7일 동안 새로 올라온 공모전이 없어요.\n'!마감'으로 진행 중인 공모전을 볼 수 있어요.";
      const lines = [`🆕 최근 올라온 공모전 ${fresh.length}건`];
      fresh.forEach((item, index) => lines.push("", ...itemLines(item, now, index)));
      return lines.join("\n");
    }

    case "검색":
    case "찾기": {
      if (!arg) return "찾을 단어를 함께 적어 주세요. 예) !검색 디자인";
      const query = arg.toLocaleLowerCase("ko");
      const found = open
        .filter((item) => [item.title, item.organizer, item.category, item.summary ?? ""].join(" ").toLocaleLowerCase("ko").includes(query))
        .sort(deadlineOrder);
      if (!found.length) return `'${clip(arg, 20)}'(으)로 찾은 진행 중 공모전이 없어요.`;
      const lines = [`🔎 '${clip(arg, 20)}' 공모전 ${found.length}건`];
      found.slice(0, 5).forEach((item, index) => lines.push("", ...itemLines(item, now, index)));
      if (found.length > 5) lines.push("", `👉 더 보기: ${siteUrl}/?q=${encodeURIComponent(arg)}`);
      return lines.join("\n");
    }

    case "분야": {
      const lines = ["📂 분야별 진행 중 공모전", ""];
      for (const name of categories) {
        const count = open.filter((item) => item.category === name && (name === "교육" || !isEducation(item))).length;
        lines.push(`· ${name} ${count}건`);
      }
      lines.push("", "예) !마감 데이터");
      return lines.join("\n");
    }

    default:
      return null; // 다른 봇의 명령일 수 있으니 모르는 명령에는 답하지 않는다.
  }
}

function isNew(item: Contest, now: Date) {
  const day = item.publishedOn ?? item.startsAt?.slice(0, 10);
  if (!day) return false;
  const age = -daysUntil(day, now);
  return age >= 0 && age <= 7;
}

export const botAnnouncementMaxLimit = botFeedMaxLimit;
