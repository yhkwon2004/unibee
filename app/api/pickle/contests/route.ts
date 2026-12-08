import { connection } from "next/server";
import { pickleCatalog, supplementLabels } from "../../../../lib/pickle";
import { siteUrl } from "../../../../lib/site";
import { getContests } from "../../../data";

/**
 * 피클이 이미 올라간 공고를 확인하는 공개 목록. 공개 갤러리와 같은 정보만 담는다.
 *
 *   GET /api/pickle/contests            마감 후 7일 이내 공고
 *   GET /api/pickle/contests?all=1      저장된 전체 공고
 *   GET /api/pickle/contests?missing=1  빈 항목(missing)이 있는 공고만
 */
export async function GET(request: Request) {
  await connection();
  const params = new URL(request.url).searchParams;
  const now = new Date();
  try {
    const { contests, pickleImportedAt } = await getContests();
    const items = pickleCatalog(contests, now, { all: params.get("all") === "1", missingOnly: params.get("missing") === "1" });
    return Response.json({
      ok: true,
      generatedAt: now.toISOString(),
      lastPickleImportAt: pickleImportedAt,
      count: items.length,
      guide: {
        skip: "url이 목록에 있거나 제목과 마감일이 같은 공고는 새로 올리지 말고, missing 항목만 채워 보내세요.",
        import: `${siteUrl}/api/pickle/import`,
        supplement: `${siteUrl}/api/pickle/supplement`,
        manage: `${siteUrl}/manage`,
        missingLabels: supplementLabels,
      },
      items,
    }, { headers: { "cache-control": "no-store", "access-control-allow-origin": "*" } });
  } catch (error) {
    console.error("Could not build the Pickle catalog.", error);
    return Response.json({ ok: false, error: "공고 데이터를 읽지 못했습니다." }, { status: 500 });
  }
}
