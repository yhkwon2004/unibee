import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "cheerio";
import curated from "../data/contests.json";
import { buildFeed } from "../lib/bot";
import { browsableContests, categories, combineContests, contestSchema, contestStatus, daysUntil, emptySnapshot, isHanyang, isSchool, isWonkwang, latestFirst, likedContests, likesStorageKey, materialRoutePrefix, parseLikeIds, pickedCategories, posterTone, posterTones, schoolFilters, schoolIds, schoolMarks, snapshotSchema, supplementarySchema, uploadedFirst, uploadedRanks } from "../lib/contests";
import { allowedMaterial, selectedMaterial } from "../lib/materials";
import { createManagerSession, validManagerSession } from "../lib/auth";
import { monthWeeks, shiftDay, shiftMonth } from "../lib/calendar";
import { contestKey, mergePickle, parsePicklePayload, visibleContests } from "../lib/pickle";
import { mergeRefresh } from "../lib/refresh";
import { parseKorea, parseKrihsList } from "../lib/sources";
import { SnapshotStorageError, updateSnapshot } from "../lib/store";

const seed = contestSchema.array().parse(curated);

test("자료 첨부는 지원 형식과 고정된 공개 다운로드 경로를 검증한다", () => {
  assert.equal(allowedMaterial("신청서.PDF", new TextEncoder().encode("%PDF-1.7")), "pdf");
  assert.equal(allowedMaterial("신청서.pdf", new TextEncoder().encode("<html>")), undefined);
  assert.equal(allowedMaterial("신청서.exe", new TextEncoder().encode("%PDF-1.7")), undefined);
  assert.equal(supplementarySchema.safeParse({ attachments: [{ label: "신청서", url: materialRoutePrefix + "a".repeat(64) + ".pdf" }] }).success, true);
  assert.equal(supplementarySchema.safeParse({ attachments: [{ label: "신청서", url: materialRoutePrefix + "../../manage" }] }).success, false);
});

test("첨부를 생략한 폼은 파일 선택으로 처리하지 않는다", () => {
  assert.equal(selectedMaterial(null), undefined);
  for (const placeholder of ["", "undefined", "blob"]) {
    assert.equal(selectedMaterial(new File([], placeholder, { type: "application/octet-stream" })), undefined);
  }
  const emptyNamedFile = new File([], "신청서.pdf");
  assert.equal(selectedMaterial(emptyNamedFile), emptyNamedFile);
  const realFile = new File(["%PDF-1.7"], "신청서.pdf");
  assert.equal(selectedMaterial(realFile), realFile);
});

test("월간 캘린더의 주 경계와 키보드 이동은 연말과 윤년을 정확히 처리한다", () => {
  const weeks = monthWeeks("2026-12-04");
  assert.equal(weeks[0][0], "2026-11-29");
  assert.equal(weeks.at(-1)?.at(-1), "2027-01-02");
  assert.ok(weeks.every((week) => week.length === 7));
  assert.equal(weeks.flat().filter((day) => day.startsWith("2026-12")).length, 31);
  assert.equal(shiftDay("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftMonth("2028-01-31", 1), "2028-02-29");
  assert.equal(shiftMonth("2027-03-31", -1), "2027-02-28");
});

test("서울 날짜와 공고의 마감 시각을 적용한다", () => {
  const contest = seed.find((item) => item.id === "krihs-397244")!;
  const today = new Date("2026-12-11T00:01:00+09:00");
  assert.equal(daysUntil(contest.endsAt, today), 0);
  assert.equal(contestStatus(contest, new Date("2026-12-11T17:59:59+09:00")), "접수 중");
  assert.equal(contestStatus(contest, new Date("2026-12-11T18:00:01+09:00")), "마감");
  assert.equal(contestStatus(contest, new Date("2026-12-02T23:59:59+09:00")), "접수 예정");
  assert.equal(contestStatus({ ...contest, endsAt: "2026-12-11" }, new Date("2026-12-11T23:59:59+09:00")), "접수 중");
  assert.equal(contestSchema.safeParse({ ...contest, endsAt: "2026-12-01" }).success, false);
});

test("정책브리핑은 확정되지 않은 참가 대상을 채우지 않으며 원문 주소로 중복을 막는다", () => {
  const page = load(`<div class="list_type event"><ul><li><a href="https://smartcity-ai.kr/?utm_source=korea">
    <span class="thumb"><img src="/example-poster.jpg"></span>
    <span class="text"><strong>[국토교통부] 시범도시 AI 공모전</strong>
    <span class="source">기간 : 2026.11.16 ~ 2026.12.14</span></span>
  </a></li></ul></div>`);
  const fetched = parseKorea(page);
  assert.equal(fetched.length, 1);
  assert.deepEqual(fetched[0].audiences, []);
  assert.equal(fetched[0].posterUrl, "https://www.korea.kr/example-poster.jpg");
  const combined = combineContests(seed, fetched);
  assert.equal(combined.length, seed.length);
  assert.equal(combined.find((item) => item.id === fetched[0].id)?.endsAt, "2026-12-14T18:00:00");
  const ids = combined.map((item) => item.id);
  assert.ok(ids.indexOf("db-insurance-finance-17") < ids.indexOf("krihs-397244"));
  const newlyCollected = { ...fetched[0], id: "new-contest", startsAt: "2027-03-01" };
  assert.equal(combineContests(seed, [newlyCollected])[0].id, "new-contest");
});

test("피클 공고는 원문 주소로 갱신하고 관리 화면에서 보완한 내용을 유지한다", () => {
  const oldSnapshot = snapshotSchema.parse({ contests: [], checkedAt: {} });
  const url = "https://example.com/contest";
  const now = new Date("2026-12-04T00:00:00Z");
  const original = { title: "피클에서 받은 공고", organizer: "주최기관", url, endsAt: "2026-12-30" };
  const pickup = parsePicklePayload({ contests: [{ ...original, posterUrl: "https://example.com/poster.png" }] });
  const initial = mergePickle(oldSnapshot, pickup, now);
  const edited = {
    ...initial,
    supplements: { [contestKey(url)]: { note: "운영자가 추가한 안내", posterUrl: "https://example.com/corrected.png" } },
  };
  const later = parsePicklePayload([{ ...original, url: `${url}/?utm_medium=link#top`, endsAt: "2026-12-31", summary: "피클 새 내용" }]);
  const latest = mergePickle(edited, later, now);
  assert.equal(latest.pickleContests.length, 1);
  assert.equal(latest.pickleContests[0].posterUrl, "https://example.com/poster.png");
  const refreshed = mergeRefresh(latest, { korea: [] }, now);
  const displayed = visibleContests(refreshed).find(({ id }) => id.startsWith("pickle-"))!;
  assert.equal(displayed.endsAt, "2026-12-31");
  assert.equal(displayed.posterUrl, "https://example.com/corrected.png");
  assert.equal(displayed.summary, "피클 새 내용");
  assert.equal(displayed.note, "운영자가 추가한 안내");
  assert.throws(() => parsePicklePayload([{ ...original, posterUrl: "javascript:alert(1)" }]));
});

test("'새로 올린 순' 정렬은 같은 공고일이면 파일에 올린 순서를 지키고, 파일에 없는 공고는 그날 뒤에 둔다", () => {
  const base = seed.find((item) => item.id === "krihs-397244")!;
  const make = (id: string, title: string, startsAt: string) => contestSchema.parse({
    ...base, id, title, publishedOn: "2026-12-08", startsAt, endsAt: "2026-12-31", url: `https://example.com/${id}`,
  });
  // 파일 맨 앞(index 0)이 가장 최근에 올린 공고다. '신규 공고순'은 접수 시작일이 늦은 쪽을 먼저 놓는다.
  const curated = [make("just-added", "방금 올린 공고", "2026-12-01"), make("added-before", "그 전에 올린 공고", "2026-12-10")];
  const uploaded = (items: typeof curated) => [...items].sort((a, b) => uploadedFirst(a, b, uploadedRanks(curated))).map(({ id }) => id);
  assert.deepEqual(uploaded(curated), ["just-added", "added-before"]);
  assert.deepEqual([...curated].sort(latestFirst).map(({ id }) => id), ["added-before", "just-added"]);
  // 자동 수집분(파일에 없는 공고)은 같은 날의 맨 뒤에 붙는다.
  const collected = contestSchema.parse({
    ...base, id: "collected", title: "자동 수집 공고", publishedOn: "2026-12-08", startsAt: "2026-12-20",
    endsAt: "2026-12-31", url: "https://example.com/collected",
  });
  assert.deepEqual(uploaded([collected, ...curated]), ["just-added", "added-before", "collected"]);
});

test("기본 목록은 data/contests.json 맨 앞에 올린 공고를 올린 순서 그대로 맨 위에 보여 준다", () => {
  const shown = visibleContests(emptySnapshot);
  const newestDay = seed.reduce((day, item) => ((item.publishedOn ?? "") > day ? item.publishedOn! : day), "");
  const sameDayInFile = seed.filter((item) => item.publishedOn === newestDay).map(({ id }) => id);
  assert.deepEqual(shown.slice(0, sameDayInFile.length).map(({ id }) => id), sameDayInFile);
  // 공고일이 같은 공고끼리는 파일에 올린 순서를 그대로 지킨다.
  const byDay = new Map<string, string[]>();
  for (const item of seed) byDay.set(item.publishedOn ?? "", [...(byDay.get(item.publishedOn ?? "") ?? []), item.id]);
  for (const [day, ids] of byDay) {
    if (!day) continue;
    assert.deepEqual(shown.filter((item) => item.publishedOn === day).map(({ id }) => id), ids, day);
  }
  // 공고일이 없는 옛 공고는 뒤에 모여, 방금 올린 공고를 아래로 밀지 않는다.
  const firstUndated = shown.findIndex(({ publishedOn }) => !publishedOn);
  assert.ok(shown.slice(firstUndated).every(({ publishedOn }) => !publishedOn));
  // 피클 API로 새로 들어온 공고도 맨 위에 온다.
  const url = "https://example.com/brand-new";
  const batch = parsePicklePayload([{ title: "방금 들어온 공고", organizer: "주최", url, publishedOn: newestDay, endsAt: "2026-12-31" }]);
  const pickup = visibleContests(mergePickle(emptySnapshot, batch, new Date("2026-12-08T09:00:00+09:00")));
  assert.equal(pickup[0].url, url);
});

test("기존 공고와 원문이 같은 피클 항목은 새 카드 대신 기존 공고의 빈 필드를 보완한다", () => {
  const known = seed.find(({ id }) => id === "korea-7329311fe930b527")!;
  const batch = parsePicklePayload([{ title: "다른 제목", organizer: known.organizer, url: known.url,
    endsAt: known.endsAt, note: "피클이 보완한 안내" }]);
  const snapshot = mergePickle(emptySnapshot, batch, new Date());
  const contests = visibleContests(snapshot);
  assert.equal(contests.length, seed.length);
  const displayed = contests.find(({ id }) => id === known.id)!;
  assert.equal(displayed.note, "피클이 보완한 안내");
  assert.equal(displayed.title, known.title);
  assert.equal(displayed.posterUrl, known.posterUrl);
});

test("관리 세션은 잘못된 서명과 변경된 관리 키를 거부한다", () => {
  const key = "local-qa-test-key";
  const session = createManagerSession(key);
  assert.equal(validManagerSession(key, session), true);
  assert.equal(validManagerSession("changed", session), false);
  assert.equal(validManagerSession(key, session.replace(/^\d+/, "1000000000")), false);
});

test("운영 환경에 Blob 저장소가 없으면 저장 오류가 설정을 안내한다", async () => {
  const vercel = process.env.VERCEL;
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  process.env.VERCEL = "1";
  delete process.env.BLOB_READ_WRITE_TOKEN;
  try {
    await assert.rejects(
      () => updateSnapshot((snapshot) => snapshot),
      (error: unknown) => error instanceof SnapshotStorageError && /Blob/.test(error.message),
    );
  } finally {
    if (vercel === undefined) delete process.env.VERCEL; else process.env.VERCEL = vercel;
    if (token !== undefined) process.env.BLOB_READ_WRITE_TOKEN = token;
  }
});

test("국토연구원 목록에서 사용자 대상과 기간을 가져온다", () => {
  const page = load(`<div class="competition"><ul class="c_list"><li><div class="c_txt">
    <a href="/board.es?list_no=397244"><h3 class="tit">데이터 스토리 챌린지</h3><ul>
      <li><strong>응모기간</strong><span>2026-12-03 ~ 2026-12-11</span></li>
      <li><strong>응모대상</strong><span>전 국민 누구나(개인)</span></li>
    </ul></a></div></li></ul></div>`);
  const [item] = parseKrihsList(page);
  assert.deepEqual(item.audiences, ["대학생", "대학원생", "일반인"]);
  assert.equal(item.endsAt, "2026-12-11");
  assert.equal(item.id, "krihs-397244");
});

test("갱신을 반복해도 기존 공고를 중복 추가하지 않고 새 마감일을 반영한다", () => {
  const now = new Date("2026-12-04T00:00:00Z");
  const item = seed.find((entry) => entry.source === "krihs")!;
  const first = mergeRefresh(emptySnapshot, { krihs: [item] }, now);
  const updated = { ...item, endsAt: "2026-12-15" };
  const merged = mergeRefresh(first, { krihs: [updated] }, new Date("2026-12-05T00:00:00Z"));
  const combined = combineContests(seed, merged.contests);
  assert.equal(merged.contests.length, 1);
  assert.equal(combined.find((entry) => entry.id === item.id)?.endsAt, "2026-12-15");
  assert.equal(mergeRefresh(merged, { korea: [] }, new Date("2026-12-06T00:00:00Z")).contests.length, 1);
  assert.deepEqual(mergeRefresh(merged, { krihs: [item] }, now), merged);
  const earlierTime = { ...item, endsAt: "2026-12-11T12:00:00" };
  assert.equal(combineContests([item], [earlierTime])[0].endsAt, "2026-12-11T12:00:00");
});

test("마감 후 7일이 지난 공고는 화면 목록에서 감추고 7일째까지는 보여 준다", () => {
  const now = new Date("2026-12-07T19:00:00+09:00");
  const open = seed.find((item) => item.id === "krihs-397244")!;
  const sixDays = { ...open, endsAt: "2026-12-01" };
  const sevenDays = { ...open, endsAt: "2026-11-30" };
  const eightDays = { ...open, endsAt: "2026-11-29" };
  const eightDaysWithTime = { ...open, endsAt: "2026-11-29T18:00:00" };
  const ids = browsableContests([sixDays, sevenDays, eightDays, eightDaysWithTime], "전체 분야", now).map(({ endsAt }) => endsAt);
  assert.deepEqual(ids, ["2026-12-01", "2026-11-30"]);
  // 분야를 직접 골라도 마감 7일 초과 감춤은 그대로 적용된다.
  assert.equal(browsableContests([eightDays], open.category, now).length, 0);
  assert.equal(browsableContests([sevenDays], open.category, now).length, 1);
});

test("'전체 분야' 기본 목록에서는 교육 항목도 함께 보여 준다", () => {
  const now = new Date("2026-12-07T19:00:00+09:00");
  const open = seed.find((item) => item.id === "krihs-397244")!;
  const education = { ...open, id: "education-item", category: "교육" as const };
  const contest = { ...open, id: "contest-item" };
  const defaultList = browsableContests([contest, education], "전체 분야", now).map(({ id }) => id);
  assert.deepEqual(defaultList, [contest.id, education.id]);
  // 교육도 마감 후 7일이 지나면 기본 목록에서 감춘다.
  const oldEducation = { ...education, id: "old-education", endsAt: "2026-11-29" };
  assert.equal(browsableContests([oldEducation], "전체 분야", now).length, 0);
  // 검색어·대상·상태 필터가 걸린 뒤에도 기본 목록 규칙은 그대로다.
  assert.equal([contest, education]
    .filter((item) => browsableContests([item], "전체 분야", now).length > 0)
    .filter((item) => item.audiences.includes("일반인") && contestStatus(item, now) === "접수 중").length, 2);
});

test("좋아요한 공고만 캘린더 목록에 남긴다", () => {
  const now = new Date("2026-12-07T19:00:00+09:00");
  const list = browsableContests(seed, "전체 분야", now);
  const [first, second] = list;
  assert.deepEqual(likedContests(list, [first.id]).map(({ id }) => id), [first.id]);
  assert.deepEqual(likedContests(list, new Set([first.id, second.id])).map(({ id }) => id), [first.id, second.id]);
  // 목록에 없는 id는 무시하고 원래 공고 순서를 지킨다.
  assert.deepEqual(likedContests(list, [second.id, "없는-공고", first.id]).map(({ id }) => id), [first.id, second.id]);
  // 좋아요가 없으면 빈 배열이다.
  assert.deepEqual(likedContests(list, []), []);
  assert.deepEqual(likedContests([], [first.id]), []);
});

test("저장된 좋아요 목록은 깨진 값을 버리고 중복을 없앤다", () => {
  assert.equal(likesStorageKey, "unibee.likes.v1");
  assert.deepEqual(parseLikeIds('["a","b","a"]'), ["a", "b"]);
  assert.deepEqual(parseLikeIds('[1, "ok", "", "  ", null]'), ["ok"]);
  assert.deepEqual(parseLikeIds(null), []);
  assert.deepEqual(parseLikeIds("not json"), []);
  assert.deepEqual(parseLikeIds('{"a":1}'), []);
});

test("원광대학교 주최·주관 공고는 주최기관 이름과 wku.ac.kr 주소로 판별한다", () => {
  // 주최기관 문자열
  assert.equal(isWonkwang({ organizer: "원광대학교 대학혁신사업과", url: "https://linkareer.com/activity/1" }), true);
  assert.equal(isWonkwang({ organizer: "원광대학교 공학교육혁신센터·앵커사업단", url: "https://example.com/a" }), true);
  // 원문·신청 주소의 호스트(wku.ac.kr 하위 도메인 포함)
  assert.equal(isWonkwang({ organizer: "주최기관", url: "https://cyber.wku.ac.kr/Cyber/ComBoard/view.jsp?cid=1" }), true);
  assert.equal(isWonkwang({ organizer: "대학일자리플러스센터", applyUrl: "https://w-job.wku.ac.kr/prog/view.do?sId=442" }), true);
  assert.equal(isWonkwang({ organizer: "주최기관", url: "https://wku.ac.kr/notice" }), true);
  // 원광대가 아닌 기관·비슷한 이름의 호스트
  assert.equal(isWonkwang({ organizer: "한국정보통신기술협회", url: "https://edu.tta.or.kr/edu/view.do" }), false);
  assert.equal(isWonkwang({ organizer: "주최기관", url: "https://notwku.ac.kr/x" }), false);
  assert.equal(isWonkwang({ organizer: "주최기관", url: "https://wku.ac.kr.evil.example/x" }), false);
  // 한양대 공고는 원광대 필터에 걸리지 않는다.
  assert.equal(isWonkwang({ organizer: "한양대학교 ERICA 창업지원단", url: "https://erica.hanyang.ac.kr/a" }), false);
});

test("한양대학교(ERICA 포함) 주최·주관 공고는 주최기관 이름과 hanyang.ac.kr 주소로 판별한다", () => {
  // 주최기관 문자열: '한양대'는 한양대학교·한양대 ERICA를 함께 잡는다.
  assert.equal(isHanyang({ organizer: "한양대학교 창업지원단", url: "https://linkareer.com/activity/2" }), true);
  assert.equal(isHanyang({ organizer: "한양대 ERICA 캠퍼스 학생처", url: "https://example.com/b" }), true);
  assert.equal(isHanyang({ organizer: "erica 창업교육센터", url: "https://example.com/c" }), true);
  // 원문·신청 주소의 호스트(hanyang.ac.kr 하위 도메인 포함)
  assert.equal(isHanyang({ organizer: "주최기관", url: "https://www.hanyang.ac.kr/web/www/notice" }), true);
  assert.equal(isHanyang({ organizer: "주최기관", applyUrl: "https://erica.hanyang.ac.kr/prog/view.do?sId=1" }), true);
  assert.equal(isHanyang({ organizer: "주최기관", url: "https://hanyang.ac.kr/notice" }), true);
  // 한양대가 아닌 기관·비슷한 이름의 호스트
  assert.equal(isHanyang({ organizer: "한국정보통신기술협회", url: "https://edu.tta.or.kr/edu/view.do" }), false);
  assert.equal(isHanyang({ organizer: "주최기관", url: "https://not-hanyang.ac.kr/x" }), false);
  assert.equal(isHanyang({ organizer: "주최기관", url: "https://hanyang.ac.kr.evil.example/x" }), false);
  assert.equal(isHanyang({ organizer: "한양여자대학교 산학협력단", url: "https://example.com/d" }), false);
  // 원광대 공고는 한양대 필터에 걸리지 않는다.
  assert.equal(isHanyang({ organizer: "원광대학교", url: "https://cyber.wku.ac.kr/a" }), false);
  // 학교 목록은 주소 쿼리 이름과 같고, 칩·배지에 쓰는 이름을 함께 둔다.
  assert.deepEqual(schoolIds, ["wku", "hyu"]);
  assert.equal(schoolFilters.hyu.name, "한양대");
  assert.equal(schoolFilters.hyu.full, "한양대학교");
  assert.deepEqual(schoolMarks({ organizer: "한양대학교", url: "https://example.com/e" }), ["hyu"]);
  assert.deepEqual(schoolMarks({ organizer: "테스트재단", url: "https://example.com/f" }), []);
  assert.equal(isSchool({ organizer: "한양대학교", url: "https://example.com/g" }, "wku"), false);
});

test("분야를 여러 개 고르면 고른 분야만 합집합으로 남고, 고르지 않으면 전체 분야다", () => {
  const now = new Date("2026-12-07T19:00:00+09:00");
  const open = seed.find((item) => item.id === "krihs-397244")!;
  const items = ["기획·아이디어", "데이터·IT", "영상·디자인", "교육"].map((category, index) =>
    ({ ...open, id: `pick-${index}`, category: category as (typeof open)["category"], endsAt: "2026-12-20" }));
  assert.deepEqual(browsableContests(items, ["기획·아이디어", "데이터·IT"], now).map(({ id }) => id), ["pick-0", "pick-1"]);
  assert.deepEqual(browsableContests(items, ["교육"], now).map(({ id }) => id), ["pick-3"]);
  // 선택이 없거나 '전체 분야'면 모든 분야가 보인다.
  assert.equal(browsableContests(items, [], now).length, 4);
  assert.equal(browsableContests(items, ["전체 분야"], now).length, 4);
  // 고른 분야라도 마감 후 7일이 지난 공고는 감춘다.
  const old = { ...items[0], id: "pick-old", endsAt: "2026-11-29" };
  assert.equal(browsableContests([old], ["기획·아이디어"], now).length, 0);
  assert.deepEqual(pickedCategories(["데이터·IT", "데이터·IT", "전체 분야"]), ["데이터·IT"]);
});

test("대학 전용 필터는 분야 선택과 AND, 고른 학교끼리는 합집합으로 묶인다", () => {
  const now = new Date("2026-12-07T19:00:00+09:00");
  const open = seed.find((item) => item.id === "krihs-397244")!;
  const wkuEducation = { ...open, id: "wku-education", category: "교육" as const, endsAt: "2026-12-20",
    organizer: "원광대학교 생명교양교육원", url: "https://cyber.wku.ac.kr/Cyber/ComBoard/view.jsp?cid=1" };
  const otherEducation = { ...open, id: "other-education", category: "교육" as const, endsAt: "2026-12-20",
    organizer: "TTA 아카데미", url: "https://edu.tta.or.kr/edu/educationWebView.do" };
  const wkuContest = { ...open, id: "wku-contest", category: "데이터·IT" as const, endsAt: "2026-12-21",
    organizer: "원광대학교", url: "https://linkareer.com/activity/1" };
  const hyuContest = { ...open, id: "hyu-contest", category: "데이터·IT" as const, endsAt: "2026-12-22",
    organizer: "한양대학교 창업지원단", url: "https://linkareer.com/activity/2" };
  const hyuEducation = { ...open, id: "hyu-education", category: "교육" as const, endsAt: "2026-12-23",
    organizer: "한양대 ERICA 비교과센터", applyUrl: "https://erica.hanyang.ac.kr/prog/view.do?sId=7" };
  const all = [wkuEducation, otherEducation, wkuContest, hyuContest, hyuEducation];
  // 원광대만: 원광대교육 + 원광대공모전
  assert.deepEqual(browsableContests(all, [], now, { schools: ["wku"] }).map(({ id }) => id),
    ["wku-education", "wku-contest"]);
  // 한양대만: 한양대공모전 + 한양대교육
  assert.deepEqual(browsableContests(all, [], now, { schools: ["hyu"] }).map(({ id }) => id),
    ["hyu-contest", "hyu-education"]);
  // 둘 다 고르면 두 학교를 합집합으로 남긴다.
  assert.deepEqual(browsableContests(all, [], now, { schools: ["wku", "hyu"] }).map(({ id }) => id),
    ["wku-education", "wku-contest", "hyu-contest", "hyu-education"]);
  // 교육 + 한양대 = 한양대 교육만(AND)
  assert.deepEqual(browsableContests(all, ["교육"], now, { schools: ["hyu"] }).map(({ id }) => id),
    ["hyu-education"]);
  assert.deepEqual(browsableContests(all, ["교육"], now, { schools: ["wku"] }).map(({ id }) => id),
    ["wku-education"]);
  // 분야만 고르면 학교 여부와 관계없이 그 분야 전체
  assert.deepEqual(browsableContests(all, ["교육"], now).map(({ id }) => id),
    ["wku-education", "other-education", "hyu-education"]);
  // 캘린더도 같은 함수로 걸러지므로 좋아요 목록과 AND로 겹친다.
  assert.deepEqual(likedContests(browsableContests(all, [], now, { schools: ["hyu"] }), ["hyu-contest", "wku-contest"])
    .map(({ id }) => id), ["hyu-contest"]);
});

test("분야 필터에서 '교육'을 고르면 교육 항목만 남는다", () => {
  const now = new Date("2026-12-07T19:00:00+09:00");
  const open = seed.find((item) => item.id === "krihs-397244")!;
  const education = { ...open, id: "education-item", category: "교육" as const };
  const educationOpen = { ...education, endsAt: "2026-12-20" };
  const contest = { ...open, id: "contest-item" };
  const educationList = browsableContests([contest, educationOpen], "교육", now).map(({ id }) => id);
  assert.deepEqual(educationList, [educationOpen.id]);
  assert.equal(browsableContests([contest, educationOpen], contest.category, now).some(({ category }) => category === "교육"), false);
});

test("포스터 자리표시자는 모든 분야에 색조를 배정하고 모르는 분야는 중립 색조로 둔다", () => {
  for (const category of categories) {
    assert.ok(posterTones.includes(posterTone(category)), category);
  }
  // 분야마다 색조가 갈려 카드가 한눈에 구분된다.
  assert.ok(new Set(categories.map((category) => posterTone(category))).size >= 3);
  assert.equal(posterTone("새로 생긴 분야"), "paper");
});

test("카톡 봇 피드는 마감이 남은 공고만 마감 임박 순으로 주고 교육은 기본으로 뺀다", () => {
  const now = new Date("2026-12-08T09:00:00+09:00");
  const make = (id: string, title: string, category: (typeof categories)[number], endsAt: string) =>
    contestSchema.parse({ id, title, organizer: "테스트재단", category, audiences: ["대학생"], endsAt, url: `https://example.com/${id}` });
  const samples = [
    make("feed-a", "가을 창업 경진대회", "기획·아이디어", "2026-12-12T18:00:00"),
    make("feed-b", "겨울 데이터 해커톤", "데이터·IT", "2026-12-10"),
    make("feed-ended", "지난 공모전", "기타", "2026-12-07"),
    make("feed-education", "동계 AI 부트캠프", "교육", "2026-12-20"),
  ];

  const basic = buildFeed(samples, now, { limit: 5, categories: [], includeEducation: false });
  assert.equal(basic.totalActive, 2);
  assert.deepEqual(basic.items.map(({ id }) => id), ["feed-b", "feed-a"]);
  assert.equal(basic.items[0].dDay, 2);
  assert.match(basic.message, /^📢 \[유니비\]/);
  assert.ok(basic.message.includes("D-2"));
  assert.ok(!basic.message.includes("지난 공모전"));
  assert.ok(!basic.message.includes("동계 AI 부트캠프"));
  assert.ok(basic.message.includes("👉 전체 보기: https://contest-radar-tau.vercel.app/"));

  // includeEducation=true 면 교육 과정까지 마감 임박 순으로 함께 들어간다.
  const withEducation = buildFeed(samples, now, { limit: 5, categories: [], includeEducation: true });
  assert.equal(withEducation.totalActive, 3);
  assert.ok(withEducation.message.includes("동계 AI 부트캠프"));

  // 분야를 고르면 그 분야만, limit 만큼만 자르고 전체 건수는 그대로 알린다.
  const narrowed = buildFeed(samples, now, { limit: 1, categories: ["데이터·IT"], includeEducation: false });
  assert.deepEqual(narrowed.items.map(({ id }) => id), ["feed-b"]);
  assert.equal(narrowed.totalActive, 1);
  assert.ok(narrowed.message.includes("진행 중 1건"));
});
