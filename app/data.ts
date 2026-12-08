import { cacheLife, cacheTag } from "next/cache";
import { emptySnapshot } from "../lib/contests";
import { visibleContests } from "../lib/pickle";
import { contestsTag } from "../lib/site";
import { readSnapshot } from "../lib/store";

/**
 * 공개 공고 목록. 저장소(Blob)를 요청마다 읽지 않도록 캐시하고, 공고가 바뀌는 모든 쓰기
 * (관리 화면, 피클 API, 자동 수집)에서 contestsTag를 무효화한다. 무효화가 빠진 경로가 있어도
 * 'minutes' 수명이 지나면 다시 읽는다.
 */
export async function getContests() {
  "use cache";
  cacheTag(contestsTag);
  cacheLife("minutes");
  const snapshot = await readSnapshot();
  return { contests: visibleContests(snapshot), pickleImportedAt: snapshot.pickleImportedAt ?? null };
}

/** 저장소를 읽지 못하면 초기 등록 공고만으로 화면을 그린다. */
export async function getContestsOrFallback() {
  try {
    return { ...(await getContests()), readFailed: false };
  } catch (error) {
    console.error("Could not read the contest snapshot.", error);
    return { contests: visibleContests(emptySnapshot), pickleImportedAt: null, readFailed: true };
  }
}
