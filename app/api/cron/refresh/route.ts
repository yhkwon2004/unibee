import { secretsMatch } from "../../../../lib/auth";
import { refreshContests } from "../../../../lib/refresh";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET is missing" }, { status: 503 });

  if (!secretsMatch(`Bearer ${secret}`, request.headers.get("authorization") ?? "")) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await refreshContests();
    return Response.json(result, { status: result.ok ? 200 : 502 });
  } catch (error) {
    console.error("Could not save the contest snapshot.", error);
    return Response.json({ error: "Could not save contest data" }, { status: 500 });
  }
}
