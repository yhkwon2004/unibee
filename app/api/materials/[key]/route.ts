import { materialKeyPattern, materialRoutePrefix } from "../../../../lib/contests";
import { readMaterial } from "../../../../lib/materials";
import { visibleContests } from "../../../../lib/pickle";
import { readSnapshot } from "../../../../lib/store";

export async function GET(_request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!materialKeyPattern.test(key)) return new Response(null, { status: 404 });
  const material = visibleContests(await readSnapshot()).flatMap((item) => item.attachments)
    .find((file) => file.url === materialRoutePrefix + key);
  if (!material) return new Response(null, { status: 404 });
  const body = await readMaterial(key);
  if (!body) return new Response(null, { status: 404 });

  const extension = key.split(".").at(-1);
  const label = material.label.replace(/[\\/\u0000-\u001f\u007f]/g, "_");
  const name = label.toLowerCase().endsWith("." + extension) ? label : label + "." + extension;
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (character) => "%" + character.charCodeAt(0).toString(16));
  return new Response(body, { headers: {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": `attachment; filename="material.${extension}"; filename*=UTF-8''${encoded}`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "public, max-age=300",
  } });
}
