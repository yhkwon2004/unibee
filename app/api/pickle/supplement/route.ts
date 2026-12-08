import { revalidateTag } from "next/cache";
import { ZodError } from "zod";
import { pickleAuthError } from "../../../../lib/auth";
import { maxPickleBytes } from "../../../../lib/contests";
import { readJsonBody } from "../../../../lib/http";
import { applySupplementBatch, parseSupplementPayload } from "../../../../lib/pickle";
import { contestsTag } from "../../../../lib/site";
import { updateSnapshot } from "../../../../lib/store";

/**
 * 이미 공개된 공고에 피클이 확인한 내용을 덧붙인다(관리 화면 '공고 보완'과 같은 동작).
 * 공고는 /api/pickle/contests가 알려 주는 key나 원문 url로 고른다.
 *
 *   {"supplements":[{"url":"https://…","summary":"…","posterUrl":"https://…"}]}
 */
export async function POST(request: Request) {
  const denied = pickleAuthError(request);
  if (denied) return denied;
  const body = await readJsonBody(request, maxPickleBytes);
  if (!body.ok) return body.response;

  try {
    const batch = parseSupplementPayload(body.value);
    let result: ReturnType<typeof applySupplementBatch> | undefined;
    await updateSnapshot((previous) => {
      result = applySupplementBatch(previous, batch);
      return result.snapshot;
    });
    revalidateTag(contestsTag, { expire: 0 });
    return Response.json({ applied: result!.applied.length, unknown: result!.unknown }, { status: result!.applied.length ? 200 : 404 });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json({ error: "Invalid supplements", issues: error.issues.map(({ path, message }) => ({ path, message })) }, { status: 422 });
    }
    console.error("Could not store Pickle supplements.", error);
    return Response.json({ error: "Could not store supplements" }, { status: 500 });
  }
}
