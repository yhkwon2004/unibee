import assert from "node:assert/strict";
import { test } from "node:test";
import { botHelp, buildAnnouncement, matchCategory, replyToCommand } from "../lib/bot-commands";
import { contestSchema } from "../lib/contests";

const now = new Date("2026-12-08T09:00:00+09:00");
const make = (id: string, endsAt: string, category = "데이터·IT", title = `공모전 ${id}`) => contestSchema.parse({
  id, title, organizer: "주최", category, audiences: [], endsAt, url: `https://example.com/${id}`,
});
const contests = [make("a", "2026-12-10"), make("b", "2026-12-20", "영상·디자인", "숏폼 디자인 공모전"), make("old", "2026-11-01"), make("edu", "2026-12-15", "교육")];

test("새 공고 공지는 cursor 뒤의 공고만 모아 한 번 알리고, 처음에는 기준만 준다", () => {
  const recent = [{ id: "a", at: "2026-12-08T00:00:00.000Z" }, { id: "b", at: "2026-12-08T01:00:00.000Z" }, { id: "old", at: "2026-12-08T01:00:00.000Z" }];
  const first = buildAnnouncement(recent, contests, now, null);
  assert.equal(first.message, null);
  assert.equal(first.cursor, "2026-12-08T01:00:00.000Z");

  const next = buildAnnouncement(recent, contests, now, "2026-12-08T00:00:00.000Z");
  assert.equal(next.count, 1, "마감된 공고는 공지하지 않는다");
  assert.match(next.message!, /새 공모전 1건[\s\S]*숏폼 디자인 공모전[\s\S]*\?c=b/);
  assert.equal(next.cursor, "2026-12-08T01:00:00.000Z");
  assert.equal(buildAnnouncement(recent, contests, now, next.cursor).message, null, "같은 공고를 두 번 올리지 않는다");
});

test("단톡방 명령어에 답하고, 모르는 글에는 조용히 있는다", () => {
  assert.equal(replyToCommand("안녕하세요", contests, [], now), null);
  assert.equal(replyToCommand("!날씨", contests, [], now), null);
  assert.equal(replyToCommand("!도움말", contests, [], now), botHelp);
  assert.match(replyToCommand("!마감", contests, [], now)!, /공모전 a/);
  assert.doesNotMatch(replyToCommand("!마감 디자인", contests, [], now)!, /공모전 a/);
  assert.match(replyToCommand("!마감 우주", contests, [], now)!, /찾지 못했어요/);
  assert.match(replyToCommand("!검색 숏폼", contests, [], now)!, /숏폼 디자인 공모전/);
  assert.match(replyToCommand("!교육", contests, [], now)!, /공모전 edu/);
  assert.match(replyToCommand("!새공고", contests, [{ id: "a", at: "2026-12-07T00:00:00.000Z" }], now)!, /최근 올라온 공모전 1건/);
  assert.match(replyToCommand("!분야", contests, [], now)!, /데이터·IT 1건/);
});

test("분야 이름은 일부만 적어도 찾는다", () => {
  assert.equal(matchCategory("데이터"), "데이터·IT");
  assert.equal(matchCategory("it"), "데이터·IT");
  assert.equal(matchCategory("디자인"), "영상·디자인");
  assert.equal(matchCategory("우주"), undefined);
});
