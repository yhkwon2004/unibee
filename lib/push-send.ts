import webpush from "web-push";
import { dateInKorea, type Contest } from "./contests";
import {
  emptyPushState, planDeadlinePush, planNewContestPush, pushConfigured, pushPayload, pushStateSchema, removeSubscriptions,
  vapidPublicKey, type Outgoing, type PushState,
} from "./push";
import { siteUrl } from "./site";
import { jsonStore } from "./store";

export const pushStore = jsonStore<PushState>({
  pathname: "contest-radar/push-v1.json", localFile: ".push.json", schema: pushStateSchema, empty: emptyPushState, label: "알림 구독",
});

async function deliver(outgoing: Outgoing[]) {
  if (!outgoing.length) return;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT?.trim() || siteUrl, vapidPublicKey(), process.env.VAPID_PRIVATE_KEY!.trim());
  const gone: string[] = [];
  let sent = 0;
  // 푸시 서비스에 한꺼번에 몰리지 않도록 10개씩 보낸다.
  for (let index = 0; index < outgoing.length; index += 10) {
    await Promise.all(outgoing.slice(index, index + 10).map(async ({ subscription, message }) => {
      try {
        await webpush.sendNotification(
          { endpoint: subscription.endpoint, keys: subscription.keys },
          pushPayload(message),
          { TTL: 60 * 60 * 24, urgency: message.tag.startsWith("due") ? "high" : "normal", topic: message.tag.slice(0, 32).replace(/[^A-Za-z0-9_-]/g, "") },
        );
        sent++;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        // 404·410: 사용자가 알림을 끄거나 앱을 지운 구독. 다음부터 보내지 않는다.
        if (status === 404 || status === 410) gone.push(subscription.endpoint);
        else console.error("Push delivery failed.", status ?? error);
      }
    }));
  }
  if (gone.length) await pushStore.update((state) => removeSubscriptions(state, gone));
  return { sent, removed: gone.length };
}

/**
 * 공고가 바뀐 뒤(피클 업로드, 관리 화면, 자동 수집) 부른다.
 * 처음 보는 공고를 구독자에게 알리고, deadlines가 true면 관심 공고 마감 알림도 하루 한 번 보낸다.
 * 알림 설정(VAPID 키)이 없으면 푸시는 건너뛰고 새 공고 기록만 남긴다.
 */
export async function notifySubscribers(contests: Contest[], options: { deadlines?: boolean } = {}) {
  // 새 공고 기록(단톡방 봇 공지)은 푸시 설정과 상관없이 남긴다. 푸시는 키가 있을 때만 보낸다.
  const canPush = pushConfigured();
  const now = new Date();
  let outgoing: Outgoing[] = [];
  await pushStore.update((state) => {
    const fresh = planNewContestPush(state, contests, now);
    let next = fresh.state;
    outgoing = fresh.outgoing;
    if (options.deadlines && canPush) {
      const due = planDeadlinePush(next, contests, now, dateInKorea(now));
      next = due.state;
      outgoing = [...outgoing, ...due.outgoing];
    }
    return next;
  });
  if (!canPush) return { skipped: true as const };
  return { skipped: false as const, ...(await deliver(outgoing)) };
}

/** after()에서 부를 때 오류가 응답에 영향을 주지 않도록 감싼다. */
export function notifyLater(contests: Contest[], options?: { deadlines?: boolean }) {
  return () => notifySubscribers(contests, options).then(
    (result) => { if (!result.skipped && result?.sent) console.info(`Push sent to ${result.sent} subscriber(s).`); },
    (error) => console.error("Could not send push notifications.", error),
  );
}
