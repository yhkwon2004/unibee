import { ZodError } from "zod";
import { readJsonBody } from "../../../../lib/http";
import { pushConfigured, subscribeSchema, unsubscribeSchema, upsertSubscription } from "../../../../lib/push";
import { pushStore } from "../../../../lib/push-send";

const maxBody = 16 * 1024;

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

/** 이 브라우저의 푸시 구독과 알림 설정(분야, 관심 공고)을 저장하거나 바꾼다. */
export async function POST(request: Request) {
  if (!pushConfigured()) return Response.json({ error: "Push is not configured" }, { status: 503 });
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const body = await readJsonBody(request, maxBody);
  if (!body.ok) return body.response;
  try {
    const input = subscribeSchema.parse(body.value);
    await pushStore.update((state) => upsertSubscription(state, input, new Date()));
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof ZodError) return Response.json({ error: "Invalid subscription" }, { status: 422 });
    console.error("Could not save the push subscription.", error);
    return Response.json({ error: "Could not save subscription" }, { status: 500 });
  }
}

/** 알림 끄기. 구독 주소를 아는 브라우저만 지울 수 있다. */
export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const body = await readJsonBody(request, maxBody);
  if (!body.ok) return body.response;
  const parsed = unsubscribeSchema.safeParse(body.value);
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 422 });
  try {
    await pushStore.update((state) => ({
      ...state, subscriptions: state.subscriptions.filter((item) => item.endpoint !== parsed.data.endpoint),
    }));
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Could not remove the push subscription.", error);
    return Response.json({ error: "Could not remove subscription" }, { status: 500 });
  }
}
