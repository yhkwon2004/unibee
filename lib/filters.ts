import { audiences, categories, schoolIds, type SchoolId } from "./contests";

/**
 * 갤러리·캘린더 화면 상태를 주소(쿼리 문자열)와 주고받는다.
 * 주소만으로 같은 화면을 다시 열 수 있어 공유·북마크·뒤로 가기에 그대로 쓰인다.
 */
export const statusOptions = ["전체", "접수 중", "접수 예정", "마감"] as const;
export const audienceOptions = ["전체 대상", ...audiences] as const;
/**
 * 정렬. 기본값은 '새로 올린 순'으로, 방금 올린 공고가 맨 위에 온다.
 * '신규 공고순'은 예전처럼 공고일(없으면 접수 시작일)을 날짜로 보고 정렬한다.
 */
export const sortOptions = { uploaded: "새로 올린 순", latest: "신규 공고순", deadline: "마감 임박순" } as const;
/** 마감까지 남은 기간으로 좁히기. all이면 제한 없음. */
export const dueOptions = { all: "전체", week: "7일 이내", month: "30일 이내" } as const;
export type BoardDue = keyof typeof dueOptions;
export const dueDays: Record<Exclude<BoardDue, "all">, number> = { week: 7, month: 30 };

export type BoardView = "gallery" | "calendar";
export type BoardSort = keyof typeof sortOptions;
export type BoardState = {
  q: string;
  view: BoardView;
  categories: string[];
  /** 대학 전용 필터로 고른 학교(여러 개면 합집합). */
  schools: SchoolId[];
  liked: boolean;
  audience: (typeof audienceOptions)[number];
  status: (typeof statusOptions)[number];
  sort: BoardSort;
  due: BoardDue;
  /** 상세 창으로 연 공고 id */
  contest: string | null;
};

export const defaultBoardState: BoardState = {
  q: "", view: "gallery", categories: [], schools: [], liked: false,
  audience: "전체 대상", status: "전체", sort: "uploaded", due: "all", contest: null,
};

type Params = URLSearchParams | Record<string, string | string[] | undefined>;

function all(params: Params, name: string): string[] {
  if (params instanceof URLSearchParams) return params.getAll(name);
  const value = params[name];
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

const one = (params: Params, name: string) => all(params, name)[0]?.trim() ?? "";
const flag = (params: Params, name: string) => ["1", "true", "on"].includes(one(params, name).toLowerCase());
const pick = <T extends string>(options: readonly T[], value: string, fallback: T) =>
  (options as readonly string[]).includes(value) ? (value as T) : fallback;

export function parseBoardState(params: Params): BoardState {
  const picked = all(params, "cat").flatMap((value) => value.split(",")).map((value) => value.trim());
  const contest = one(params, "c");
  return {
    q: one(params, "q").slice(0, 80),
    view: one(params, "view") === "calendar" ? "calendar" : "gallery",
    categories: [...new Set(picked.filter((value) => (categories as readonly string[]).includes(value)))],
    schools: schoolIds.filter((school) => flag(params, school)),
    liked: flag(params, "liked"),
    audience: pick(audienceOptions, one(params, "aud"), "전체 대상"),
    status: pick(statusOptions, one(params, "status"), "전체"),
    // 예전 주소의 ?sort=latest, ?sort=deadline은 그대로 받는다.
    sort: pick(Object.keys(sortOptions) as BoardSort[], one(params, "sort"), "uploaded"),
    due: pick(["week", "month"] as const, one(params, "due"), "all" as BoardDue) as BoardDue,
    contest: /^[a-z0-9-]{1,140}$/.test(contest) ? contest : null,
  };
}

/** 결과를 좁히는 필터 수(검색어·정렬·보기 제외). 필터 버튼 배지에 쓴다. */
export function activeFilterCount(state: BoardState) {
  return state.categories.length + state.schools.length + Number(state.liked) +
    Number(state.audience !== "전체 대상") + Number(state.status !== "전체") + Number(state.due !== "all");
}

/** 기본값과 다른 항목만 담은 쿼리 문자열. 모두 기본값이면 빈 문자열이다. */
export function boardSearch(state: BoardState): string {
  const params = new URLSearchParams();
  if (state.q.trim()) params.set("q", state.q.trim());
  if (state.view !== "gallery") params.set("view", state.view);
  for (const category of state.categories) params.append("cat", category);
  for (const school of state.schools) params.set(school, "1");
  if (state.liked) params.set("liked", "1");
  if (state.audience !== "전체 대상") params.set("aud", state.audience);
  if (state.status !== "전체") params.set("status", state.status);
  if (state.sort !== "uploaded") params.set("sort", state.sort);
  if (state.due !== "all") params.set("due", state.due);
  if (state.contest) params.set("c", state.contest);
  const text = params.toString();
  return text ? `?${text}` : "";
}
