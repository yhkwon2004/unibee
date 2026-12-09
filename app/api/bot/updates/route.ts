import { connection } from "next/server";
import { buildAnnouncement } from "../../../../lib/bot-commands";
import { pushStore } from "../../../../lib/push-send";
import { getContests } from "../../../data";

/**
 * 단톡방 공지 봇이 몇 분마다 부르는 주소.
 *
 *   /api/bot/updates?after=<지난번 cursor>
 *
 * after 뒤에 새로 올라온 공고가 있으면 단톡방에 그대로 올릴 message를 준다(없으면 null).
 * 응답의 cursor를 저장해 다음 요청의 after로 보낸다. after 없이 부르면 기준(cursor)만 준다.
 */
export async function GET(request: Request) {
  await connection();
  const after = new URL(request.url).searchParams.get("after")?.trim() || null;
  if (after && Number.isNaN(Date.parse(after))) {
    return Response.json({ ok: false, error: "after는 이전 응답의 cursor(ISO 시각)여야 합니다." }, { status: 400 });
  }
  try {
    const [{ contests }, state] = await Promise.all([getContests(), pushStore.read()]);
    const result = buildAnnouncement(state.recent, contests, new Date(), after);
    return Response.json({ ok: true, ...result }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("Could not build bot updates.", error);
    return Response.json({ ok: false, error: "공고 데이터를 읽지 못했습니다." }, { status: 500 });
  }
}
