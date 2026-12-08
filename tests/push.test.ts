import assert from "node:assert/strict";
import { test } from "node:test";
import { contestSchema, type Contest } from "../lib/contests";
import {
  emptyPushState, isPushEndpoint, planDeadlinePush, planNewContestPush, subscribeSchema, upsertSubscription, type PushState,
} from "../lib/push";

const now = new Date("2026-12-08T09:00:00+09:00");
const contest = (id: string, endsAt: string, category: Contest["category"] = "데이터·IT") => contestSchema.parse({
  id, title: `공모전 ${id}`, organizer: "주최", category, audiences: [], endsAt, url: `https://example.com/${id}`,
});
const keys = { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" };
const input = (endpoint: string, extra: object = {}) => subscribeSchema.parse({ subscription: { endpoint, keys }, ...extra });

test("알려진 브라우저 푸시 서비스 주소만 구독으로 받는다", () => {
  assert.ok(isPushEndpoint("https://fcm.googleapis.com/fcm/send/abc"));
  assert.ok(isPushEndpoint("https://web.push.apple.com/QGx"));
  assert.ok(isPushEndpoint("https://wns2-par02p.notify.windows.com/w/?token=1"));
  assert.ok(!isPushEndpoint("http://fcm.googleapis.com/fcm/send/abc"));
  assert.ok(!isPushEndpoint("https://evil.example/fcm.googleapis.com"));
  assert.ok(!isPushEndpoint("https://127.0.0.1/push"));
  assert.throws(() => input("https://internal.service/push"));
});

test("같은 브라우저가 다시 구독하면 설정만 바뀐다", () => {
  let state = upsertSubscription(emptyPushState, input("https://fcm.googleapis.com/fcm/send/a"), now);
  state = upsertSubscription(state, input("https://fcm.googleapis.com/fcm/send/a", { categories: ["교육"], likes: ["x-1"] }), now);
  assert.equal(state.subscriptions.length, 1);
  assert.deepEqual(state.subscriptions[0].categories, ["교육"]);
  assert.deepEqual(state.subscriptions[0].likes, ["x-1"]);
});

test("처음 실행은 기준점만 만들고, 이후 새로 보이는 공고만 고른 분야 구독자에게 알린다", () => {
  const base = [contest("a", "2026-12-20")];
  let state: PushState = {
    ...emptyPushState,
    subscriptions: [
      upsertSubscription(emptyPushState, input("https://fcm.googleapis.com/fcm/send/all"), now).subscriptions[0],
      upsertSubscription(emptyPushState, input("https://fcm.googleapis.com/fcm/send/edu", { categories: ["교육"] }), now).subscriptions[0],
      upsertSubscription(emptyPushState, input("https://fcm.googleapis.com/fcm/send/off", { newContests: false }), now).subscriptions[0],
    ],
  };
  const first = planNewContestPush(state, base, now);
  assert.equal(first.outgoing.length, 0, "기준점이 없으면 기존 공고 전체를 알리지 않는다");
  state = first.state;

  const next = [...base, contest("b", "2026-12-30"), contest("closed", "2026-12-01")];
  const second = planNewContestPush(state, next, now);
  assert.deepEqual(second.outgoing.map((item) => item.subscription.endpoint), ["https://fcm.googleapis.com/fcm/send/all"]);
  assert.equal(second.outgoing[0].message.title, "새 공고 · 데이터·IT");
  assert.equal(second.outgoing[0].message.url, "/?c=b");
  assert.equal(planNewContestPush(second.state, next, now).outgoing.length, 0, "한 번 알린 공고는 다시 알리지 않는다");
});

test("관심 공고 마감 알림은 오늘·내일 마감만, 하루에 한 번 보낸다", () => {
  const contests = [contest("today", "2026-12-08"), contest("tomorrow", "2026-12-09"), contest("later", "2026-12-20")];
  const state: PushState = {
    ...emptyPushState,
    subscriptions: [upsertSubscription(emptyPushState, input("https://fcm.googleapis.com/fcm/send/a", { likes: ["later", "tomorrow", "today"] }), now).subscriptions[0]],
  };
  const plan = planDeadlinePush(state, contests, now, "2026-12-08");
  assert.equal(plan.outgoing.length, 1);
  assert.equal(plan.outgoing[0].message.title, "관심 공고 2건이 곧 마감돼요");
  assert.match(plan.outgoing[0].message.body, /오늘 마감[\s\S]*내일 마감/);
  assert.equal(planDeadlinePush(plan.state, contests, now, "2026-12-08").outgoing.length, 0);
});
