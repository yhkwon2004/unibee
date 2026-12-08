import { revalidateTag } from "next/cache";
import { connection } from "next/server";
import { secretsMatch } from "../../../../lib/auth";
import { refreshContests } from "../../../../lib/refresh";
import { contestsTag } from "../../../../lib/site";

export const maxDuration = 45;

export async function GET(request: Request) {
  await connection();
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET is missing" }, { status: 503 });

  if (!secretsMatch(`Bearer ${secret}`, request.headers.get("authorization") ?? "")) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await refreshContests();
    if (result.count !== undefined) revalidateTag(contestsTag, "max");
    return Response.json(result, { status: result.ok ? 200 : 502 });
  } catch (error) {
    console.error("Could not save the contest snapshot.", error);
    return Response.json({ error: "Could not save contest data" }, { status: 500 });
  }
}
