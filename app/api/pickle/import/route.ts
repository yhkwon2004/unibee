import { ZodError } from "zod";
import { secretsMatch } from "../../../../lib/auth";
import { maxPickleBytes } from "../../../../lib/contests";
import { mergePickle, parsePicklePayload } from "../../../../lib/pickle";
import { updateSnapshot } from "../../../../lib/store";

export async function POST(request: Request) {
  const key = process.env.PICKLE_INGEST_TOKEN;
  if (!key) return Response.json({ error: "Pickle import is not configured" }, { status: 503 });
  if (!secretsMatch(`Bearer ${key}`, request.headers.get("authorization") ?? "")) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!request.headers.get("content-type")?.split(";")[0].trim().toLowerCase().endsWith("/json") || !request.body) {
    return Response.json({ error: "Send a JSON body" }, { status: 415 });
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let text = "";
  let payload: unknown;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxPickleBytes) {
        await reader.cancel();
        return Response.json({ error: "JSON body exceeds 64 KB" }, { status: 413 });
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    payload = JSON.parse(text);
  } catch {
    return Response.json({ error: "Invalid UTF-8 JSON" }, { status: 400 });
  } finally {
    reader.releaseLock();
  }

  try {
    const batch = parsePicklePayload(payload);
    const snapshot = await updateSnapshot((previous) => mergePickle(previous, batch, new Date()));
    return Response.json({ accepted: batch.length, lastImportedAt: snapshot.pickleImportedAt });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json({ error: "Invalid contests", issues: error.issues.map(({ path, message }) => ({ path, message })) }, { status: 422 });
    }
    console.error("Could not store Pickle contests.", error);
    return Response.json({ error: "Could not store contests" }, { status: 500 });
  }
}
