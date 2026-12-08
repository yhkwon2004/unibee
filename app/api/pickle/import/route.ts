import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { ZodError } from "zod";
import { pickleAuthError } from "../../../../lib/auth";
import { maxPickleBytes } from "../../../../lib/contests";
import { readJsonBody } from "../../../../lib/http";
import { mergePickle, parsePicklePayload, planPickleImport, visibleContests, type ImportPlan } from "../../../../lib/pickle";
import { notifyLater } from "../../../../lib/push-send";
import { contestsTag } from "../../../../lib/site";
import { updateSnapshot } from "../../../../lib/store";

/**
 * 피클(또는 자동화 스크립트)이 찾은 공고를 올린다. 원문 주소가 같은 공고는 갱신하고,
 * 다른 주소에 같은 제목·마감일로 실린 공고는 중복으로 건너뛴다.
 */
export async function POST(request: Request) {
  const denied = pickleAuthError(request);
  if (denied) return denied;
  const body = await readJsonBody(request, maxPickleBytes);
  if (!body.ok) return body.response;

  try {
    const batch = parsePicklePayload(body.value);
    let plan: ImportPlan | undefined;
    const snapshot = await updateSnapshot((previous) => {
      plan = planPickleImport(previous, batch);
      return plan.accepted.length ? mergePickle(previous, plan.accepted, new Date()) : previous;
    });
    revalidateTag(contestsTag, { expire: 0 });
    // 새 공고가 있으면 응답을 보낸 뒤 구독자에게 푸시 알림을 보낸다.
    if (plan!.created) after(notifyLater(visibleContests(snapshot)));
    return Response.json({
      accepted: plan!.accepted.length,
      created: plan!.created,
      updated: plan!.updated,
      duplicates: plan!.duplicates,
      lastImportedAt: snapshot.pickleImportedAt,
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json({ error: "Invalid contests", issues: error.issues.map(({ path, message }) => ({ path, message })) }, { status: 422 });
    }
    console.error("Could not store Pickle contests.", error);
    return Response.json({ error: "Could not store contests" }, { status: 500 });
  }
}
