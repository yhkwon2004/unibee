import { botCategoryNames, botFeedDefaultLimit, botFeedMaxLimit, buildFeed, type FeedOptions } from "../../../../lib/bot";
import { allCategories } from "../../../../lib/contests";
import { visibleContests } from "../../../../lib/pickle";
import { readSnapshot } from "../../../../lib/store";

export const dynamic = "force-dynamic";

const truthy = ["true", "1", "yes", "y", "on"];

function badRequest(error: string) {
  return Response.json({ ok: false, error }, { status: 400 });
}

/**
 * 카카오톡 단톡방 봇(MessengerBot R)이 주기적으로 읽어 가는 공개 피드.
 *
 *   /api/bot/feed?limit=5&category=데이터·IT,기획·아이디어&includeEducation=true
 *
 * - limit: 1~15 (기본 5)
 * - category: 분야 이름을 쉼표로 여러 개. 없으면 전체 분야
 * - includeEducation: true면 '교육' 분류까지 포함(기본은 제외)
 *
 * 마감이 지나지 않은 공고만 마감 임박 순으로 주고, 단톡방에 그대로 올릴 수 있는
 * message 문자열을 함께 담는다.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;

  const rawLimit = params.get("limit")?.trim();
  let limit = botFeedDefaultLimit;
  if (rawLimit) {
    const parsed = Number(rawLimit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > botFeedMaxLimit) {
      return badRequest(`limit은 1~${botFeedMaxLimit} 사이의 정수여야 합니다.`);
    }
    limit = parsed;
  }

  const rawCategory = params.get("category")?.trim() ?? "";
  const picked = rawCategory
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value !== "" && value !== allCategories && value !== "전체");
  const unknown = picked.filter((value) => !(botCategoryNames as readonly string[]).includes(value));
  if (unknown.length) {
    return badRequest(`알 수 없는 분야입니다: ${unknown.join(", ")} (가능한 분야: ${botCategoryNames.join(", ")})`);
  }

  const includeEducation = truthy.includes((params.get("includeEducation") ?? "").trim().toLowerCase());
  const options: FeedOptions = { limit, categories: [...new Set(picked)], includeEducation };

  const now = new Date();
  try {
    const snapshot = await readSnapshot();
    const feed = buildFeed(visibleContests(snapshot), now, options);
    return Response.json(
      {
        ok: true,
        generatedAt: now.toISOString(),
        totalActive: feed.totalActive,
        items: feed.items,
        message: feed.message,
        filters: options,
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    console.error("Could not build the bot feed.", error);
    return Response.json({ ok: false, error: "공고 데이터를 읽지 못했습니다." }, { status: 500 });
  }
}
