import { daysUntil, sourceIds, type Contest, type Snapshot, type SourceId } from "./contests";
import { fetchSource } from "./sources";
import { updateSnapshot } from "./store";

export function mergeRefresh(previous: Snapshot, results: Partial<Record<SourceId, Contest[]>>, now: Date): Snapshot {
  const checkedAt = { ...previous.checkedAt };
  const records = new Map(previous.contests.map((item) => [item.id, item]));
  for (const source of sourceIds) {
    const fresh = results[source];
    if (!fresh || (checkedAt[source] ?? "") >= now.toISOString()) continue;
    checkedAt[source] = now.toISOString();
    for (const item of fresh) records.set(item.id, item);
  }
  return { ...previous, checkedAt, contests: [...records.values()].filter((item) => daysUntil(item.endsAt, now) >= -120) };
}

export async function refreshContests() {
  const now = new Date();
  const settled = await Promise.allSettled(sourceIds.map((id) => fetchSource(id, now)));
  const results: Partial<Record<SourceId, Contest[]>> = {};
  const failures: SourceId[] = [];
  for (const [index, result] of settled.entries()) {
    const source = sourceIds[index];
    if (result.status === "fulfilled") {
      results[source] = result.value;
    } else {
      failures.push(source);
      console.error(`Refresh failed for ${source}`, result.reason);
    }
  }
  if (failures.length === sourceIds.length) return { ok: false, failures };
  const snapshot = await updateSnapshot((previous) => mergeRefresh(previous, results, now));
  return { ok: failures.length === 0, failures, checkedAt: snapshot.checkedAt, count: snapshot.contests.length, snapshot };
}
