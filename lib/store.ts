import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { emptySnapshot, snapshotSchema, type Snapshot } from "./contests";

const pathname = "contest-radar/snapshot-v1.json";
const localPath = join(process.cwd(), "data", ".snapshot.json");
export const blobConnected = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

// 저장소 설정 때문에 저장하지 못한 경우입니다. 관리 화면이 원인을 그대로 안내할 수 있게 구분합니다.
export class SnapshotStorageError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "SnapshotStorageError";
  }
}

async function readBlob() {
  // Compressed downloads return a weak ETag that Blob rejects for conditional writes.
  const result = await get(pathname, { access: "private", useCache: false, headers: { "accept-encoding": "identity" } });
  if (!result) return { snapshot: emptySnapshot, etag: undefined };
  if (result.statusCode !== 200) throw new Error("Blob snapshot is unavailable.");
  const snapshot = snapshotSchema.parse(await new Response(result.stream).json());
  return { snapshot, etag: result.blob.etag };
}

export async function readSnapshot(): Promise<Snapshot> {
  if (blobConnected()) return (await readBlob()).snapshot;
  if (process.env.VERCEL) return emptySnapshot;
  try {
    return snapshotSchema.parse(JSON.parse(await readFile(localPath, "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptySnapshot;
    throw error;
  }
}

// shortcut: 로컬 쓰기는 한 프로세스에서 직렬화합니다. 여러 인스턴스의 쓰기는 Blob에서 처리합니다.
let localWrite: Promise<unknown> = Promise.resolve();

export async function updateSnapshot(update: (previous: Snapshot) => Snapshot) {
  if (blobConnected()) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const { snapshot, etag } = await readBlob();
      const next = update(snapshot);
      try {
        await put(pathname, JSON.stringify(next), {
          access: "private", addRandomSuffix: false, allowOverwrite: Boolean(etag),
          ifMatch: etag, contentType: "application/json",
        });
        return next;
      } catch (error) {
        const firstWriteConflict = !etag && (error as Error).message.includes("already exists");
        if (attempt === 2 || (!(error instanceof BlobPreconditionFailedError) && !firstWriteConflict)) {
          throw new SnapshotStorageError(
            `공고 저장소(Vercel Blob)에 쓰지 못했습니다. Vercel 프로젝트의 Blob 저장소 연결과 BLOB_READ_WRITE_TOKEN 권한을 확인해 주세요. 원인: ${error instanceof Error ? error.message : String(error)}`,
            { cause: error },
          );
        }
      }
    }
  }
  if (process.env.VERCEL) {
    throw new SnapshotStorageError("운영 환경에 공고 저장소가 연결되지 않았습니다. Vercel 프로젝트에 Private Blob 저장소를 연결하고 BLOB_READ_WRITE_TOKEN을 등록해 주세요.");
  }

  const saved = localWrite.then(async () => {
    const next = update(await readSnapshot());
    const tempPath = join(process.cwd(), "data", `.snapshot-${randomUUID()}.json`);
    try {
      await writeFile(tempPath, JSON.stringify(next, null, 2), "utf8");
      await rename(tempPath, localPath);
    } finally {
      await rm(tempPath, { force: true });
    }
    return next;
  });
  localWrite = saved.catch(() => {});
  return saved;
}
