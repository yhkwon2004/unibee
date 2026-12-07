import { createHash } from "node:crypto";
import { z } from "zod";
import curated from "../data/contests.json";
import { combineContests, contestSchema, latestFirst, pickleContestSchema, type Snapshot } from "./contests";

const initialContests = contestSchema.array().parse(curated);
const payloadSchema = z.array(pickleContestSchema).min(1).max(30);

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

export function mergePickle(snapshot: Snapshot, batch: ReturnType<typeof parsePicklePayload>, now: Date): Snapshot {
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
  }).sort(latestFirst);
}
