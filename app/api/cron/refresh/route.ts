import { revalidateTag } from "next/cache";
import { after, connection } from "next/server";
import { secretsMatch } from "../../../../lib/auth";
import { visibleContests } from "../../../../lib/pickle";
import { notifyLater } from "../../../../lib/push-send";
import { refreshContests } from "../../../../lib/refresh";
import { contestsTag } from "../../../../lib/site";
import { readSnapshot } from "../../../../lib/store";

export const maxDuration = 45;

export async function GET(request: Request) {
  await connection();
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET is missing" }, { status: 503 });

  if (!secretsMatch(`Bearer ${secret}`, request.headers.get("authorization") ?? "")) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { snapshot, ...result } = await refreshContests();
    if (result.count !== undefined) revalidateTag(contestsTag, "max");
    // 하루 한 번 도는 수집 뒤에 새 공고 알림과 관심 공고 마감(오늘·내일) 알림을 보낸다.
    after(notifyLater(visibleContests(snapshot ?? await readSnapshot()), { deadlines: true }));
    return Response.json(result, { status: result.ok ? 200 : 502 });
  } catch (error) {
    console.error("Could not save the contest snapshot.", error);
    return Response.json({ error: "Could not save contest data" }, { status: 500 });
  }
}
