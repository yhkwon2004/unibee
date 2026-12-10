import assert from "node:assert/strict";
import { test } from "node:test";
import { emptySnapshot } from "../lib/contests";
import { activeFilterCount, boardSearch, defaultBoardState, parseBoardState, sortOptions } from "../lib/filters";
import { deadlineIcs, googleCalendarUrl } from "../lib/ics";
import {
  applySupplementBatch, contestKey, mergePickle, parsePicklePayload, parseSupplementPayload, pickleCatalog,
  planPickleImport, titleFingerprint, visibleContests,
} from "../lib/pickle";
import { picklePrompt } from "../lib/pickle-prompt";
import { localPoster, siteUrl } from "../lib/site";

const now = new Date("2026-12-08T09:00:00+09:00");

test("피클 목록은 기존 공고의 key와 비어 있는 항목을 알려 준다", () => {
  const contests = visibleContests(emptySnapshot);
  const catalog = pickleCatalog(contests, now);
  assert.ok(catalog.length > 0);
  for (const entry of catalog) {
    assert.match(entry.key, /^[a-f0-9]{32}$/);
    assert.equal(entry.key, contestKey(entry.url));
    assert.ok(entry.dDay >= -7, "기본 목록은 마감 후 7일 이내만 준다");
  }
  assert.ok(pickleCatalog(contests, now, { all: true }).length >= catalog.length);
  const missing = pickleCatalog(contests, now, { missingOnly: true });
  assert.ok(missing.every((entry) => entry.missing.length > 0));
});

test("피클이 다시 보낸 공고는 갱신하고, 다른 주소의 같은 제목·마감일은 중복으로 건너뛴다", () => {
  const known = visibleContests(emptySnapshot).find((item) => item.endsAt >= "2026-12-10")!;
  const batch = parsePicklePayload({ contests: [
    { title: known.title, organizer: known.organizer, url: known.url, endsAt: known.endsAt, summary: "보완" },
    { title: ` ${known.title}!! `, organizer: "다른 사이트", url: "https://linkareer.com/activity/1", endsAt: known.endsAt.slice(0, 10) },
    { title: "새로 찾은 공모전", organizer: "주최", url: "https://example.com/new", endsAt: "2027-01-31" },
    { title: "새로 찾은 공모전", organizer: "주최", url: "https://example.org/copy", endsAt: "2027-01-31" },
  ] });
  const plan = planPickleImport(emptySnapshot, batch);
  assert.equal(plan.updated, 1);
  assert.equal(plan.created, 1);
  assert.deepEqual(plan.duplicates.map((item) => item.url), ["https://linkareer.com/activity/1", "https://example.org/copy"]);
  const next = mergePickle(emptySnapshot, plan.accepted, now);
  const shown = visibleContests(next);
  assert.equal(shown.length, visibleContests(emptySnapshot).length + 1);
  assert.equal(titleFingerprint("AI 공모전 (2026)"), titleFingerprint("ai공모전2026"));
});

test("피클 보완 API 형식은 key나 url로 공고를 고르고 없는 공고는 따로 알려 준다", () => {
  const known = visibleContests(emptySnapshot)[0];
  const batch = parseSupplementPayload({ supplements: [
    { url: `${known.url}#top`, note: "피클이 확인한 안내" },
    { key: contestKey(known.url), attachments: [{ label: "신청서", url: "https://example.com/form.pdf" }] },
    { url: "https://example.com/unknown", summary: "없는 공고" },
  ] });
  const result = applySupplementBatch(emptySnapshot, batch);
  assert.equal(result.applied.length, 2);
  assert.deepEqual(result.unknown, ["https://example.com/unknown"]);
  const shown = visibleContests(result.snapshot).find((item) => item.id === known.id)!;
  assert.equal(shown.note, "피클이 확인한 안내");
  assert.ok(shown.attachments.some((file) => file.url === "https://example.com/form.pdf"));
  assert.throws(() => parseSupplementPayload([{ url: known.url }]), "보완할 항목이 없으면 거부한다");
  assert.throws(() => parseSupplementPayload([{ url: known.url, key: contestKey(known.url), note: "x" }]));
  assert.throws(() => parseSupplementPayload([{ url: known.url, title: "제목 바꾸기" }]), "공고 제목은 보완으로 바꾸지 않는다");
});

test("화면 상태는 주소로 주고받고 잘못된 값은 기본값으로 둔다", () => {
  const state = parseBoardState(new URLSearchParams("q=AI&view=calendar&cat=데이터·IT&cat=없는분야&wku=1&hyu=1&aud=대학원생&status=접수 중&sort=deadline&due=week&c=gling-2026"));
  assert.deepEqual(state, {
    q: "AI", view: "calendar", categories: ["데이터·IT"], schools: ["wku", "hyu"], liked: false,
    audience: "대학원생", status: "접수 중", sort: "deadline", due: "week", contest: "gling-2026",
  });
  assert.deepEqual(parseBoardState(new URLSearchParams(boardSearch(state))), state);
  assert.equal(boardSearch(defaultBoardState), "");
  assert.deepEqual(parseBoardState({ aud: "외계인", c: "<script>", view: "x", due: "year" }), defaultBoardState);
  assert.equal(activeFilterCount(state), 6);
  assert.equal(activeFilterCount(defaultBoardState), 0);
  assert.deepEqual(parseBoardState({ cat: ["교육,기타"] }).categories, ["교육", "기타"]);
});

test("대학 전용 필터는 주소에 학교별 플래그로 남고 예전 원광대 주소도 그대로 읽는다", () => {
  assert.deepEqual(defaultBoardState.schools, []);
  // 예전 주소(?wku=1)는 원광대 선택 하나로 읽힌다.
  assert.deepEqual(parseBoardState(new URLSearchParams("wku=1")).schools, ["wku"]);
  assert.deepEqual(parseBoardState(new URLSearchParams("hyu=1")).schools, ["hyu"]);
  assert.deepEqual(parseBoardState(new URLSearchParams("wku=1&hyu=1")).schools, ["wku", "hyu"]);
  // 값이 꺼진 플래그·모르는 학교는 선택으로 보지 않는다.
  assert.deepEqual(parseBoardState(new URLSearchParams("wku=0&hyu=off&knu=1")).schools, []);
  assert.equal(boardSearch({ ...defaultBoardState, schools: ["hyu"] }), "?hyu=1");
  assert.equal(boardSearch({ ...defaultBoardState, schools: ["wku", "hyu"] }), "?wku=1&hyu=1");
  assert.equal(boardSearch({ ...defaultBoardState, schools: ["wku"], categories: ["교육"] }), "?cat=%EA%B5%90%EC%9C%A1&wku=1");
  assert.equal(activeFilterCount({ ...defaultBoardState, schools: ["hyu"] }), 1);
  assert.equal(activeFilterCount({ ...defaultBoardState, schools: ["wku", "hyu"] }), 2);
});

test("정렬 기본값은 '새로 올린 순'이고 예전 주소의 정렬값도 그대로 읽는다", () => {
  assert.equal(defaultBoardState.sort, "uploaded");
  assert.equal(sortOptions.uploaded, "새로 올린 순");
  assert.deepEqual(parseBoardState(new URLSearchParams("")), defaultBoardState);
  assert.equal(parseBoardState(new URLSearchParams("sort=latest")).sort, "latest");
  assert.equal(parseBoardState(new URLSearchParams("sort=uploaded")).sort, "uploaded");
  assert.equal(parseBoardState(new URLSearchParams("sort=없는정렬")).sort, "uploaded");
  // 기본값과 같으면 주소에 쓰지 않고, 다른 정렬만 주소에 담는다.
  assert.equal(boardSearch({ ...defaultBoardState, sort: "deadline" }), "?sort=deadline");
  assert.equal(boardSearch({ ...defaultBoardState, sort: "latest" }), "?sort=latest");
});

test("마감일은 하루 일정 .ics와 Google 캘린더 주소로 내보낸다", () => {
  const item = { id: "sample-1", title: "쉼표, 세미콜론; 공모전", organizer: "주최", endsAt: "2026-12-31T18:00:00", url: "https://example.com/a" };
  const ics = deadlineIcs(item, new Date("2026-12-08T00:00:00Z"));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20261231"));
  assert.ok(ics.includes("DTEND;VALUE=DATE:20270101"));
  assert.ok(ics.includes("SUMMARY:[마감] 쉼표\\, 세미콜론\; 공모전"));
  assert.ok(ics.split("\r\n").every((line) => new TextEncoder().encode(line).byteLength <= 75));
  const url = new URL(googleCalendarUrl(item));
  assert.equal(url.searchParams.get("dates"), "20261231/20270101");
});

test("피클 요청문은 기존 목록을 먼저 확인하게 하고, 같은 사이트 포스터는 상대 경로로 읽는다", () => {
  const prompt = picklePrompt(siteUrl);
  assert.ok(prompt.includes(`${siteUrl}/llms.txt`));
  assert.ok(prompt.includes(`${siteUrl}/manage`));
  assert.ok(prompt.includes('"contests"'));
  assert.equal(localPoster(`${siteUrl}/posters/a.jpg`), "/posters/a.jpg");
  assert.equal(localPoster("https://example.com/posters/a.jpg"), "https://example.com/posters/a.jpg");
});
