/**
 * 요청 본문을 크기 제한을 지키며 UTF-8 JSON으로 읽는다. Content-Length를 믿지 않고
 * 스트림을 세면서 읽어, 제한을 넘으면 바로 끊는다.
 */
export async function readJsonBody(request: Request, maxBytes: number): Promise<
  { ok: true; value: unknown } | { ok: false; response: Response }
> {
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  if (!type.endsWith("/json") || !request.body) {
    return { ok: false, response: Response.json({ error: "Send a JSON body" }, { status: 415 }) };
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return { ok: false, response: Response.json({ error: `JSON body exceeds ${Math.round(maxBytes / 1024)} KB` }, { status: 413 }) };
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, response: Response.json({ error: "Invalid UTF-8 JSON" }, { status: 400 }) };
  } finally {
    reader.releaseLock();
  }
}
