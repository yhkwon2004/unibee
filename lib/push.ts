import { z } from "zod";
import { categories, contestStatus, daysUntil, type Contest } from "./contests";
import { contestKey } from "./pickle";
import { siteName } from "./site";

/* ───────────── 웹 푸시 알림: 구독 저장과 보낼 알림 계산 ───────────── */

/**
 * 알려진 브라우저 푸시 서비스만 받는다. 아무 주소나 받으면 서버가 임의의 곳으로 요청을 보내게 된다.
 * (Chrome·Edge: FCM / Firefox: Mozilla / Safari: Apple / Windows: WNS)
 */
const pushHosts = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/,
  /\.push\.apple\.com$/, /\.notify\.windows\.com$/, /^push\.services\.mozilla\.com$/];
export function isPushEndpoint(value: string) {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password && !url.port && pushHosts.some((host) => host.test(url.hostname));
}

const base64url = z.string().min(16).max(256).regex(/^[A-Za-z0-9_-]+={0,2}$/);
export const maxLikes = 300;
export const maxSubscriptions = 20_000;

export const pushPreferencesSchema = z.object({
  newContests: z.boolean().default(true),
  deadlines: z.boolean().default(true),
  /** 비어 있으면 모든 분야. */
  categories: z.array(z.enum(categories)).max(categories.length).default([]),
  likes: z.array(z.string().min(1).max(140).regex(/^[a-z0-9-]+$/)).max(maxLikes).default([]),
});

export const subscribeSchema = z.object({
  subscription: z.object({
    endpoint: z.string().max(1024).refine(isPushEndpoint, "지원하지 않는 푸시 주소입니다."),
    expirationTime: z.number().nullable().optional(),
    keys: z.object({ p256dh: base64url, auth: base64url }),
  }),
}).extend(pushPreferencesSchema.shape).strict();

export const unsubscribeSchema = z.object({ endpoint: z.string().max(1024) }).strict();

const subscriptionRecord = pushPreferencesSchema.extend({
  endpoint: z.string(),
  keys: z.object({ p256dh: z.string(), auth: z.string() }),
  updatedAt: z.iso.datetime(),
});
export type PushSubscriptionRecord = z.infer<typeof subscriptionRecord>;

export const pushStateSchema = z.object({
  subscriptions: z.array(subscriptionRecord).default([]),
  /** 이미 알린(또는 처음 본) 공고 key. null이면 아직 기준점이 없어 첫 실행에는 알리지 않는다. */
  seenKeys: z.array(z.string()).nullable().default(null),
  /** 관심 공고 마감 알림을 마지막으로 보낸 날(한국 날짜). 하루에 한 번만 보낸다. */
  deadlineSentOn: z.iso.date().nullable().default(null),
  /** 새로 올라온 공고 기록(단톡방 봇 공지용). 오래된 것부터 지운다. */
  recent: z.array(z.object({ id: z.string(), at: z.iso.datetime() })).default([]),
});
export type PushState = z.infer<typeof pushStateSchema>;
export const emptyPushState: PushState = pushStateSchema.parse({});

export function upsertSubscription(state: PushState, input: z.infer<typeof subscribeSchema>, now: Date): PushState {
  const { subscription, ...preferences } = input;
  const others = state.subscriptions.filter((item) => item.endpoint !== subscription.endpoint);
  if (others.length >= maxSubscriptions) throw new Error("Too many push subscriptions.");
  return {
    ...state,
    subscriptions: [...others, { ...preferences, endpoint: subscription.endpoint, keys: subscription.keys, updatedAt: now.toISOString() }],
  };
}

export function removeSubscriptions(state: PushState, endpoints: Iterable<string>): PushState {
  const gone = new Set(endpoints);
  return { ...state, subscriptions: state.subscriptions.filter((item) => !gone.has(item.endpoint)) };
}

export type PushMessage = { title: string; body: string; url: string; tag: string };
export type Outgoing = { subscription: PushSubscriptionRecord; message: PushMessage };

const seenLimit = 5000;
const recentLimit = 300;

/**
 * 새로 보이는 공고를 찾아 구독자별 알림을 만든다. 마감된 공고는 알리지 않는다.
 * 돌려주는 state에는 지금 공고들이 기준점(seenKeys)으로 기록된다.
 */
export function planNewContestPush(state: PushState, contests: Contest[], now: Date): { state: PushState; outgoing: Outgoing[] } {
  const keys = contests.map((item) => contestKey(item.url));
  const seen = new Set(state.seenKeys ?? []);
  const fresh = state.seenKeys === null ? [] : contests.filter((item, index) =>
    !seen.has(keys[index]) && contestStatus(item, now) !== "마감");
  const nextSeen = [...new Set([...keys, ...(state.seenKeys ?? [])])].slice(0, seenLimit);
  const outgoing: Outgoing[] = [];
  if (fresh.length) {
    for (const subscription of state.subscriptions) {
      if (!subscription.newContests) continue;
      const wanted = subscription.categories.length
        ? fresh.filter((item) => subscription.categories.includes(item.category))
        : fresh;
      if (wanted.length) outgoing.push({ subscription, message: newContestMessage(wanted) });
    }
  }
  const at = now.toISOString();
  const recent = [...state.recent, ...fresh.map((item) => ({ id: item.id, at }))].slice(-recentLimit);
  return { state: { ...state, seenKeys: nextSeen, recent }, outgoing };
}

export function newContestMessage(items: Contest[]): PushMessage {
  if (items.length === 1) {
    const [item] = items;
    return { title: `새 공고 · ${item.category}`, body: `${item.title}\n${item.organizer}`, url: `/?c=${item.id}`, tag: `new-${item.id}` };
  }
  const names = items.slice(0, 3).map((item) => `· ${item.title}`).join("\n");
  return {
    title: `새 공고 ${items.length}건`,
    body: items.length > 3 ? `${names}\n외 ${items.length - 3}건` : names,
    url: "/?sort=latest",
    tag: "new-contests",
  };
}

/** 관심 공고 중 오늘·내일 마감인 것을 구독자별로 묶는다. 같은 날 두 번 보내지 않는다. */
export function planDeadlinePush(state: PushState, contests: Contest[], now: Date, today: string): { state: PushState; outgoing: Outgoing[] } {
  if (state.deadlineSentOn === today) return { state, outgoing: [] };
  const byId = new Map(contests.map((item) => [item.id, item]));
  const outgoing: Outgoing[] = [];
  for (const subscription of state.subscriptions) {
    if (!subscription.deadlines || !subscription.likes.length) continue;
    const due = subscription.likes
      .map((id) => byId.get(id))
      .filter((item): item is Contest => Boolean(item))
      .map((item) => ({ item, days: daysUntil(item.endsAt, now) }))
      .filter(({ days }) => days === 0 || days === 1)
      .sort((a, b) => a.days - b.days);
    if (!due.length) continue;
    const [first] = due;
    const when = (days: number) => (days === 0 ? "오늘 마감" : "내일 마감");
    outgoing.push({
      subscription,
      message: due.length === 1
        ? { title: `관심 공고 ${when(first.days)}`, body: first.item.title, url: `/?c=${first.item.id}`, tag: `due-${first.item.id}` }
        : {
          title: `관심 공고 ${due.length}건이 곧 마감돼요`,
          body: due.slice(0, 3).map(({ item, days }) => `· ${item.title} (${when(days)})`).join("\n"),
          url: "/?liked=1&sort=deadline",
          tag: "due-liked",
        },
    });
  }
  return { state: { ...state, deadlineSentOn: today }, outgoing };
}

export const vapidPublicKey = () => process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";
export const pushConfigured = () => Boolean(vapidPublicKey() && process.env.VAPID_PRIVATE_KEY?.trim());

/** 알림 본문(서비스 워커가 읽는 JSON). */
export function pushPayload(message: PushMessage) {
  return JSON.stringify({ ...message, app: siteName });
}
