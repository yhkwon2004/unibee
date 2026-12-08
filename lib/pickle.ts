import { createHash } from "node:crypto";
import { z } from "zod";
import curated from "../data/contests.json";
import {
  combineContests, contestSchema, contestStatus, daysUntil, pickleContestSchema, supplementarySchema, uploadedFirst,
  uploadedRanks, type Contest, type Snapshot,
} from "./contests";

const initialContests = contestSchema.array().parse(curated);
const payloadSchema = z.array(pickleContestSchema).min(1).max(30);
export const maxPickleBatch = 30;

export function contestKey(value: string) {
  const url = new URL(value);
  url.hash = "";
  url.pathname = url.pathname.replace(/\/+$/, "") || "/";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_.*|fbclid|gclid|pageIndex|pageItm|searchGbn|searchOrderSort)$/i.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return createHash("sha256").update(url.href).digest("hex").slice(0, 32);
}

export function parsePicklePayload(value: unknown) {
  if (value && typeof value === "object" && "contests" in value) return payloadSchema.parse(value.contests);
  return payloadSchema.parse(value);
}

export type PickleBatch = ReturnType<typeof parsePicklePayload>;

export function mergePickle(snapshot: Snapshot, batch: PickleBatch, now: Date): Snapshot {
  const byUrl = new Map(snapshot.pickleContests.map((item) => [contestKey(item.url), item]));
  for (const item of batch) {
    const key = contestKey(item.url);
    const current = byUrl.get(key);
    byUrl.set(key, contestSchema.parse({
      ...current,
      ...item,
      id: `pickle-${key}`,
      category: item.category ?? current?.category ?? "기타",
      audiences: item.audiences ?? current?.audiences ?? [],
    }));
  }
  return { ...snapshot, pickleContests: [...byUrl.values()], pickleImportedAt: now.toISOString() };
}

export function visibleContests(snapshot: Snapshot) {
  // '새로 올린 순' 정렬에 쓰는 올린 순서. 파일에 올린 공고가 앞쪽 index일수록 최근이고,
  // 피클 API로만 들어온 공고는 파일 뒤에 덧붙인 셈이므로 가장 최근에 올린 것으로 본다(배열의 뒤쪽이 더 최근).
  const uploaded = uploadedRanks(initialContests);
  snapshot.pickleContests.forEach((item, index) => {
    if (!uploaded.has(item.id)) uploaded.set(item.id, -index - 1);
  });
  const byUrl = new Map(snapshot.pickleContests.map((item) => [contestKey(item.url), item]));
  for (const item of combineContests(initialContests, snapshot.contests)) {
    const key = contestKey(item.url);
    const imported = byUrl.get(key);
    byUrl.set(key, {
      ...imported,
      ...item,
      summary: item.summary ?? imported?.summary,
      eligibility: item.eligibility ?? imported?.eligibility,
      posterUrl: item.posterUrl ?? imported?.posterUrl,
      applyUrl: item.applyUrl ?? imported?.applyUrl,
      attachments: item.attachments.length ? item.attachments : (imported?.attachments ?? []),
      audiences: item.audiences.length ? item.audiences : (imported?.audiences ?? []),
    });
  }
  return [...byUrl.entries()].map(([key, item]) => {
    const supplement = snapshot.supplements[key];
    if (!supplement) return item;
    const attachments = new Map([...item.attachments, ...(supplement.attachments ?? [])].map((file) => [file.url, file]));
    return { ...item, ...supplement, attachments: [...attachments.values()] };
  }).sort((a, b) => uploadedFirst(a, b, uploaded));
}

/* ───────────── 피클이 기존 공고를 찾고 이어서 올리기 위한 도구 ───────────── */

/** 비어 있으면 피클이 채워 주면 좋은 항목과 화면에 보일 이름. */
export const supplementLabels = {
  summary: "공고 요약",
  posterUrl: "포스터",
  eligibility: "참가 조건",
  audiences: "참가 대상",
  startsAt: "접수 시작일",
} as const;
export type MissingField = keyof typeof supplementLabels;

export function missingFields(item: Contest): MissingField[] {
  return (Object.keys(supplementLabels) as MissingField[]).filter((field) => {
    const value = item[field];
    return Array.isArray(value) ? value.length === 0 : !value;
  });
}

export type CatalogEntry = {
  key: string;
  id: string;
  title: string;
  organizer: string;
  category: string;
  url: string;
  applyUrl: string | null;
  startsAt: string | null;
  endsAt: string;
  publishedOn: string | null;
  status: string;
  dDay: number;
  missing: MissingField[];
};

/**
 * 피클이 읽어 갈 기존 공고 목록. 원문 주소(url)와 key로 이미 있는 공고를 알아보고,
 * missing에 적힌 빈 항목을 같은 url로 다시 보내 채울 수 있다.
 * 기본은 마감 후 7일 이내 공고만, all이면 저장된 전부를 준다.
 */
export function pickleCatalog(contests: Contest[], now: Date, options: { all?: boolean; missingOnly?: boolean } = {}): CatalogEntry[] {
  return contests
    .filter((item) => options.all || daysUntil(item.endsAt, now) >= -7)
    .map((item) => ({
      key: contestKey(item.url),
      id: item.id,
      title: item.title,
      organizer: item.organizer,
      category: item.category,
      url: item.url,
      applyUrl: item.applyUrl ?? null,
      startsAt: item.startsAt ?? null,
      endsAt: item.endsAt,
      publishedOn: item.publishedOn ?? null,
      status: contestStatus(item, now),
      dDay: daysUntil(item.endsAt, now),
      missing: missingFields(item),
    }))
    .filter((entry) => !options.missingOnly || entry.missing.length > 0);
}

/** 제목 비교용 지문: 공백·기호·대소문자 차이를 무시한다. */
export function titleFingerprint(title: string) {
  return title.normalize("NFKC").toLocaleLowerCase("ko").replace(/[^\p{L}\p{N}]+/gu, "");
}

export type ImportPlan = {
  accepted: PickleBatch;
  created: number;
  updated: number;
  duplicates: { title: string; url: string; existingUrl: string }[];
};

/**
 * 피클이 보낸 묶음을 나눈다.
 * - 원문 주소가 이미 있는 공고: 갱신(빈 항목 보완 포함)
 * - 원문 주소는 다르지만 제목과 마감일이 같은 공고: 다른 사이트에 옮겨 실린 중복으로 보고 건너뜀
 * - 나머지: 새 공고
 */
export function planPickleImport(snapshot: Snapshot, batch: PickleBatch): ImportPlan {
  const visible = visibleContests(snapshot);
  const keys = new Set(visible.map((item) => contestKey(item.url)));
  const titles = new Map(visible.map((item) => [`${titleFingerprint(item.title)}|${item.endsAt.slice(0, 10)}`, item.url]));
  const plan: ImportPlan = { accepted: [], created: 0, updated: 0, duplicates: [] };
  const seen = new Set<string>();
  for (const item of batch) {
    const key = contestKey(item.url);
    const fingerprint = `${titleFingerprint(item.title)}|${item.endsAt.slice(0, 10)}`;
    const sameTitle = titles.get(fingerprint);
    if (seen.has(key)) {
      // 같은 묶음 안에서 같은 원문이 다시 나오면 mergePickle이 뒤의 값으로 합친다.
      plan.accepted.push(item);
      continue;
    }
    if (keys.has(key)) {
      plan.updated++;
    } else if (sameTitle && contestKey(sameTitle) !== key) {
      plan.duplicates.push({ title: item.title, url: item.url, existingUrl: sameTitle });
      continue;
    } else {
      plan.created++;
      titles.set(fingerprint, item.url);
    }
    seen.add(key);
    plan.accepted.push(item);
  }
  return plan;
}

const keyPattern = /^[a-f0-9]{32}$/;
const pickleSupplementSchema = supplementarySchema.extend({
  key: z.string().regex(keyPattern).optional(),
  url: z.httpUrl().max(2048).optional(),
}).strict()
  .refine((value) => Boolean(value.key) !== Boolean(value.url), "key 또는 url 중 하나만 넣어 주세요.")
  .refine((value) => Object.keys(value).some((field) => field !== "key" && field !== "url"), "보완할 항목을 하나 이상 넣어 주세요.");
const supplementPayloadSchema = z.array(pickleSupplementSchema).min(1).max(maxPickleBatch);

export function parseSupplementPayload(value: unknown) {
  if (value && typeof value === "object" && "supplements" in value) return supplementPayloadSchema.parse(value.supplements);
  return supplementPayloadSchema.parse(value);
}

export class ContestMissingError extends Error {
  constructor(readonly key: string) {
    super(`Contest ${key} is not listed.`);
    this.name = "ContestMissingError";
  }
}

/** 공개 중인 공고(key)에 보완 내용을 덧씌운다. 첨부는 주소 기준으로 합친다. */
export function applySupplement(snapshot: Snapshot, key: string, supplement: z.infer<typeof supplementarySchema>): Snapshot {
  if (!visibleContests(snapshot).some((item) => contestKey(item.url) === key)) throw new ContestMissingError(key);
  const previous = snapshot.supplements[key];
  const attachments = new Map([...(previous?.attachments ?? []), ...(supplement.attachments ?? [])].map((file) => [file.url, file]));
  const updated = supplementarySchema.parse({
    ...previous, ...supplement, ...(attachments.size ? { attachments: [...attachments.values()] } : {}),
  });
  return { ...snapshot, supplements: { ...snapshot.supplements, [key]: updated } };
}

/** 피클 API 보완 묶음을 한 번에 적용한다. 목록에 없는 공고는 건너뛰고 알려 준다. */
export function applySupplementBatch(snapshot: Snapshot, batch: ReturnType<typeof parseSupplementPayload>) {
  let next = snapshot;
  const applied: string[] = [];
  const unknown: string[] = [];
  for (const { key, url, ...supplement } of batch) {
    const target = key ?? contestKey(url!);
    try {
      next = applySupplement(next, target, supplement);
      applied.push(target);
    } catch (error) {
      if (!(error instanceof ContestMissingError)) throw error;
      unknown.push(url ?? target);
    }
  }
  return { snapshot: next, applied, unknown };
}
