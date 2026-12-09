import { connection } from "next/server";
import { replyToCommand } from "../../../../lib/bot-commands";
import { pushStore } from "../../../../lib/push-send";
import { getContests } from "../../../data";

/**
 * 단톡방에 올라온 '!'로 시작하는 글에 답한다.
 *
 *   /api/bot/command?text=!마감 데이터
 *
 * reply가 null이면 봇 명령이 아니므로 아무 말도 하지 않는다.
 */
export async function GET(request: Request) {
  await connection();
  const text = (new URL(request.url).searchParams.get("text") ?? "").slice(0, 200);
  if (!text.trim().startsWith("!")) return Response.json({ ok: true, reply: null });
  try {
    const [{ contests }, state] = await Promise.all([getContests(), pushStore.read()]);
    return Response.json({ ok: true, reply: replyToCommand(text, contests, state.recent, new Date()) }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("Could not answer the bot command.", error);
    return Response.json({ ok: false, error: "공고 데이터를 읽지 못했습니다." }, { status: 500 });
  }
}
