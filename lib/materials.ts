import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { get, put } from "@vercel/blob";
import { materialExtensions, materialKeyPattern, materialMaxBytes } from "./contests";
import { blobConnected } from "./store";

const blobPrefix = "contest-radar/materials/";
const localDir = join(process.cwd(), "data", ".materials");
const signature = (bytes: Uint8Array, prefix: number[]) => prefix.every((byte, index) => bytes[index] === byte);

export function selectedMaterial(value: FormDataEntryValue | null) {
  if (!(value instanceof File)) return undefined;
  // The multipart decoder can turn an empty filename into the string "undefined".
  if (value.size === 0 && (!value.name || value.name === "undefined" || value.name === "blob")) return undefined;
  return value;
}

export function allowedMaterial(name: string, body: Uint8Array) {
  if (body.byteLength === 0 || body.byteLength > materialMaxBytes) return undefined;
  const extension = materialExtensions.find((value) => name.toLowerCase().endsWith("." + value));
  switch (extension) {
    case "pdf": return signature(body, [37, 80, 68, 70, 45]) ? extension : undefined;
    case "hwp": return signature(body, [208, 207, 17, 224, 161, 177, 26, 225]) ? extension : undefined;
    case "jpg":
    case "jpeg": return signature(body, [255, 216, 255]) ? extension : undefined;
    case "png": return signature(body, [137, 80, 78, 71, 13, 10, 26, 10]) ? extension : undefined;
    case "hwpx":
    case "docx":
    case "xlsx":
    case "pptx":
    case "zip": return signature(body, [80, 75, 3, 4]) ? extension : undefined;
    default: return undefined;
  }
}

export async function saveMaterial(body: Uint8Array<ArrayBuffer>, extension: (typeof materialExtensions)[number]) {
  const key = createHash("sha256").update(body).digest("hex") + "." + extension;
  // shortcut: 보완 내용 저장 전 실패한 파일은 공개 링크가 생기지 않습니다. 미사용 파일이 쌓이면 정리 작업을 추가합니다.
  if (blobConnected()) {
    await put(blobPrefix + key, Buffer.from(body), {
      access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/octet-stream",
    });
  } else {
    if (process.env.VERCEL) throw new Error("Connect a private Vercel Blob store before uploading materials.");
    await mkdir(localDir, { recursive: true });
    const temporary = join(localDir, randomUUID() + ".tmp");
    try {
      await writeFile(temporary, body);
      await rename(temporary, join(localDir, key));
    } finally {
      await rm(temporary, { force: true });
    }
  }
  return key;
}

export async function readMaterial(key: string) {
  if (!materialKeyPattern.test(key)) return null;
  if (blobConnected()) {
    const item = await get(blobPrefix + key, { access: "private" });
    return item?.statusCode === 200 ? item.stream : null;
  }
  if (process.env.VERCEL) return null;
  try {
    return new Uint8Array(await readFile(join(localDir, key)));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
