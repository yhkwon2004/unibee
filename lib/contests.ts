import { z } from "zod";

export const audiences = ["대학생", "대학원생", "일반인"] as const;
export const categories = ["기획·아이디어", "데이터·IT", "영상·디자인", "학술·논문", "인문·사회", "기타", "교육"] as const;
export const sourceIds = ["korea", "krihs"] as const;
export const materialExtensions = ["pdf", "hwp", "hwpx", "docx", "xlsx", "pptx", "jpg", "jpeg", "png", "zip"] as const;
export const materialKeyPattern = new RegExp("^[a-f0-9]{64}\\.(" + materialExtensions.join("|") + ")$");
export const materialRoutePrefix = "/api/materials/";
export const materialMaxBytes = 3 * 1024 * 1024;
export const maxPickleBytes = 64 * 1024;

const date = z.iso.date();
const kstDate = z.union([date, z.iso.datetime({ local: true }).refine((value) => !value.endsWith("Z"))]);
const link = z.httpUrl().max(2048).refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password;
});

export const posterLink = link.refine((value) => value.startsWith("https://"), "포스터에는 HTTPS 이미지 주소가 필요합니다.");
const materialLink = z.union([link, z.string().refine((value) =>
  value.startsWith(materialRoutePrefix) && materialKeyPattern.test(value.slice(materialRoutePrefix.length)))]);
export const supplementarySchema = z.object({
  eligibility: z.string().trim().min(1).max(240).optional(),
  summary: z.string().trim().min(1).max(1500).optional(),
  note: z.string().trim().min(1).max(1500).optional(),
  applyUrl: link.optional(),
  posterUrl: posterLink.optional(),
  attachments: z.array(z.object({ label: z.string().trim().min(1).max(180), url: materialLink })).max(12).optional(),
});

const contestFields = supplementarySchema.extend({
  id: z.string().min(1).max(140).regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(1).max(220),
  organizer: z.string().trim().min(1).max(160),
  category: z.enum(categories),
  audiences: z.array(z.enum(audiences)).max(3),
  publishedOn: date.optional(),
  startsAt: kstDate.optional(),
  endsAt: kstDate,
  url: link,
  attachments: supplementarySchema.shape.attachments.default([]),
  source: z.enum(sourceIds).optional(),
});

const validSchedule = (contest: { startsAt?: string; endsAt: string }) =>
  !contest.startsAt || deadlineTime(contest.startsAt, false) <= deadlineTime(contest.endsAt);
const scheduleIssue = {
  path: ["endsAt"],
  message: "The deadline must be on or after the start.",
};

export const contestSchema = contestFields.refine(validSchedule, scheduleIssue);
export const pickleContestSchema = contestFields.omit({ id: true, source: true }).extend({
  category: contestFields.shape.category.optional(),
  audiences: contestFields.shape.audiences.optional(),
  attachments: supplementarySchema.shape.attachments,
}).strict().refine(validSchedule, scheduleIssue);

export type Contest = z.infer<typeof contestSchema>;
export type Audience = (typeof audiences)[number];
export type SourceId = (typeof sourceIds)[number];

export const snapshotSchema = z.object({
  contests: z.array(contestSchema),
  checkedAt: z.partialRecord(z.enum(sourceIds), z.iso.datetime()),
  pickleContests: z.array(contestSchema).default([]),
  supplements: z.record(z.string().regex(/^[a-f0-9]{32}$/), supplementarySchema).default({}),
  pickleImportedAt: z.iso.datetime().optional(),
});

export type Snapshot = z.infer<typeof snapshotSchema>;
export const emptySnapshot = snapshotSchema.parse({ contests: [], checkedAt: {} });

const DAY_MS = 86_400_000;
const koreanDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });

export function dateInKorea(now: Date) {
  return koreanDay.format(now);
}

export function deadlineTime(value: string, end = true) {
  const local = value.length === 10 ? `${value}T${end ? "23:59:59.999" : "00:00:00"}` : value;
  return Date.parse(`${local}+09:00`);
}

export function contestStatus(contest: Contest, now: Date) {
  if (now.getTime() > deadlineTime(contest.endsAt)) return "마감";
  if (contest.startsAt && now.getTime() < deadlineTime(contest.startsAt, false)) return "접수 예정";
  return "접수 중";
}

export function daysUntil(endsAt: string, now: Date) {
  return (Date.parse(endsAt.slice(0, 10)) - Date.parse(dateInKorea(now))) / DAY_MS;
}

/** 마감 후 이만큼(일)이 지난 공고는 화면에서 감춘다. */
export const archiveGraceDays = 7;
/** 분야 필터에서 아무것도 고르지 않았을 때를 가리키는 값. */
export const allCategories = "전체 분야";
/** 분야 필터에서 따로 좁혀 볼 수 있는 분류(기본 '전체 분야' 목록에도 함께 보인다). */
export const educationCategory = "교육";

/** 학교 전용 필터의 판별 근거가 되는 공고 필드. */
type SchoolSource = { organizer?: string; url?: string; applyUrl?: string };

/**
 * 대학 전용 필터 목록. 키는 주소 쿼리 이름이기도 하다(`?wku=1`, `?hyu=1`).
 * organizers는 주최기관 이름에 들어 있으면 그 학교로 보는 말(소문자로 비교), hosts는
 * 원문·신청 주소의 호스트(하위 도메인 포함)다. 학교를 더하려면 여기에 한 줄만 넣으면
 * 필터 칩·주소 상태·카드 배지가 함께 따라온다.
 */
export const schoolFilters = {
  wku: { name: "원광대", full: "원광대학교", organizers: ["원광대"], hosts: ["wku.ac.kr"] },
  // 한양대 ERICA(안산) 캠퍼스는 erica.hanyang.ac.kr이라 hosts에 함께 걸린다.
  hyu: { name: "한양대", full: "한양대학교", organizers: ["한양대", "erica"], hosts: ["hanyang.ac.kr"] },
} as const;
export type SchoolId = keyof typeof schoolFilters;
export const schoolIds = Object.keys(schoolFilters) as SchoolId[];

function hostUnder(value: string | undefined, hosts: readonly string[]) {
  if (!value || !URL.canParse(value)) return false;
  const host = new URL(value).hostname.toLowerCase().replace(/\.$/, "");
  return hosts.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

/**
 * 그 학교가 주최·주관한 공고인지. 주최기관 이름에 학교 이름이 들어 있거나
 * 원문·신청 주소가 그 학교 도메인(하위 도메인 포함)이면 그렇게 본다.
 */
export function isSchool(contest: SchoolSource, school: SchoolId) {
  const spec = schoolFilters[school];
  const organizer = contest.organizer?.toLocaleLowerCase("ko") ?? "";
  if (spec.organizers.some((hint) => organizer.includes(hint))) return true;
  return [contest.url, contest.applyUrl].some((value) => hostUnder(value, spec.hosts));
}

/** 원광대학교가 주최·주관한 공고인지. */
export function isWonkwang(contest: SchoolSource) {
  return isSchool(contest, "wku");
}

/** 한양대학교(ERICA 포함)가 주최·주관한 공고인지. */
export function isHanyang(contest: SchoolSource) {
  return isSchool(contest, "hyu");
}

/** 공고 카드에 붙일 학교 배지(보통 0~1개, 둘 다면 둘 다). */
export function schoolMarks(contest: SchoolSource) {
  return schoolIds.filter((school) => isSchool(contest, school));
}

export function isEducation(contest: Pick<Contest, "category">) {
  return contest.category === educationCategory;
}

/** 포스터 자리표시자가 쓰는 색조. 분야마다 다른 색조를 배정해 카드가 한눈에 구분되게 한다. */
export const posterTones = ["amber", "slate", "gold", "paper"] as const;
export type PosterTone = (typeof posterTones)[number];
const categoryTones: Record<string, PosterTone> = {
  "기획·아이디어": "amber",
  "데이터·IT": "slate",
  "영상·디자인": "gold",
  "학술·논문": "paper",
  "인문·사회": "gold",
  "기타": "slate",
  "교육": "amber",
};

/** 분야 이름에 맞는 자리표시자 색조. 새 분야가 생겼을 때는 중립 색조로 둔다. */
export function posterTone(category: string): PosterTone {
  return categoryTones[category] ?? "paper";
}

/**
 * 마감일로부터 7일이 지난(8일째인) 공고인지. 마감 당일부터 7일째까지는 그대로 보인다.
 * 감춤은 화면에서만 하고 data/contests.json 같은 데이터 행은 지우지 않는다(서버리스에서 쓰기 불가, 기록 보존).
 */
export function isArchived(contest: Pick<Contest, "endsAt">, now: Date) {
  return daysUntil(contest.endsAt, now) < -archiveGraceDays;
}

/**
 * 기본 목록('전체 분야')에 넣을 공고인지: 마감 후 7일이 지나지 않은 것.
 * 교육 분류도 기본 목록에 그대로 보이고, '교육' 필터는 그중 교육만 좁혀 보는 용도다.
 */
export function defaultBrowsable(contest: Pick<Contest, "endsAt">, now: Date) {
  return !isArchived(contest, now);
}

/** 체크박스로 고른 분야 목록. '전체 분야'와 빈 값은 선택에서 뺀다. */
export function pickedCategories(filter: string | readonly string[]): string[] {
  const values = typeof filter === "string" ? [filter] : filter;
  return [...new Set(values)].filter((value) => value !== allCategories && value.trim() !== "");
}

/**
 * 분야 필터에 맞춘 화면 노출 목록. 모든 분야에서 마감 후 7일이 지난 공고는 빠지고,
 * 분야를 고르지 않으면 모든 분류(교육 포함)가, 여러 개를 고르면 그 분야들이 모두 남는다.
 * 대학 전용 필터(schools)는 고른 학교 중 하나에 해당하면 남기고(여러 개면 합집합),
 * 분야 선택과는 AND로 묶인다.
 */
export function browsableContests<T extends Pick<Contest, "category" | "endsAt"> & SchoolSource>(
  contests: T[], filter: string | readonly string[], now: Date, options: { schools?: readonly SchoolId[] } = {},
): T[] {
  const picked = new Set(pickedCategories(filter));
  const schools = options.schools ?? [];
  return contests.filter((item) => defaultBrowsable(item, now) &&
    (picked.size === 0 || picked.has(item.category)) &&
    (schools.length === 0 || schools.some((school) => isSchool(item, school))));
}

/** 좋아요(관심) 표시를 브라우저에 보관하는 localStorage 키. 서버에는 쓰지 않는다. */
export const likesStorageKey = "unibee.likes.v1";
const maxLikes = 500;

/**
 * 관심 공고만 남긴다. 저장된 좋아요 id와 공고 id가 맞는 항목만 원래 순서대로 돌려준다.
 * 좋아요가 없으면 빈 배열이다.
 */
export function likedContests<T extends Pick<Contest, "id">>(contests: T[], likeIds: Iterable<string>): T[] {
  const ids = new Set(likeIds);
  return ids.size ? contests.filter((item) => ids.has(item.id)) : [];
}

/** localStorage에 저장된 값을 쓸 수 있는 id 목록으로 바꾼다. 깨진 값이나 다른 형식은 빈 목록. */
export function parseLikeIds(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((id): id is string => typeof id === "string" && id.trim() !== ""))]
      .slice(0, maxLikes);
  } catch {
    return [];
  }
}

export function showDate(value: string) {
  const [day, time] = value.split("T");
  const clock = time?.endsWith(":00") ? time.slice(0, 5) : time;
  return day.replaceAll("-", ".") + (clock ? ` ${clock}` : "");
}

/** '신규 공고순': 공고일(없으면 접수 시작일)이 최근인 것 먼저, 접수 시작일·제목 순. */
export function latestFirst(a: Contest, b: Contest) {
  const aDay = a.publishedOn ?? a.startsAt?.slice(0, 10) ?? "";
  const bDay = b.publishedOn ?? b.startsAt?.slice(0, 10) ?? "";
  return bDay.localeCompare(aDay) ||
    Number(Boolean(b.publishedOn)) - Number(Boolean(a.publishedOn)) ||
    (b.startsAt ?? "").localeCompare(a.startsAt ?? "") ||
    a.title.localeCompare(b.title, "ko");
}

/**
 * '새로 올린 순': 공고일(publishedOn)이 최근인 공고 먼저, 같은 날이면 목록 파일에 올린 순서대로.
 * uploaded는 공고 id별로 '몇 번째로 올렸는지'를 담은 지도이고, 작을수록 최근에 올린 공고다
 * (data/contests.json은 새 공고를 맨 앞에 넣는다). 지도에 없는 공고(자동 수집분)는 그날의 맨 뒤에 둔다.
 * 공고일이 없는 옛 공고는 뒤로 모아 두어, 방금 올린 공고가 그 아래로 밀리지 않게 한다.
 */
export function uploadedFirst(a: Contest, b: Contest, uploaded: ReadonlyMap<string, number> = new Map()) {
  const day = (b.publishedOn ?? "").localeCompare(a.publishedOn ?? "");
  if (day) return day;
  const aPosted = uploaded.get(a.id) ?? Number.MAX_SAFE_INTEGER;
  const bPosted = uploaded.get(b.id) ?? Number.MAX_SAFE_INTEGER;
  if (aPosted !== bPosted) return aPosted - bPosted;
  return latestFirst(a, b);
}

/** 목록 파일에 올린 순서: 배열의 앞쪽 index일수록 최근에 올린 공고다. */
export function uploadedRanks(items: { id: string }[]) {
  return new Map(items.map((item, index) => [item.id, index]));
}

export function combineContests(curated: Contest[], collected: Contest[]) {
  const records = new Map(collected.map((item) => [item.id, item]));
  for (const item of curated) {
    const current = records.get(item.id);
    records.set(item.id, current ? {
      ...current,
      ...item,
      startsAt: mergeSchedule(item.startsAt, current.startsAt),
      endsAt: mergeSchedule(item.endsAt, current.endsAt) ?? item.endsAt,
      attachments: item.attachments.length ? item.attachments : current.attachments,
    } : item);
  }
  return [...records.values()].sort(latestFirst);
}

function mergeSchedule(curated?: string, current?: string) {
  if (!current) return curated;
  if (current.length === 10 && current === curated?.slice(0, 10)) return curated;
  return current;
}
