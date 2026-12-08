import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import type { z } from "zod";
import { emptySnapshot, snapshotSchema, type Snapshot } from "./contests";

export const blobConnected = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

// 저장소 설정 때문에 저장하지 못한 경우입니다. 관리 화면이 원인을 그대로 안내할 수 있게 구분합니다.
export class SnapshotStorageError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "SnapshotStorageError";
  }
}

/**
 * JSON 문서 하나를 운영에서는 Private Blob에, 로컬에서는 data/ 아래 파일에 둔다.
 * 쓰기는 ETag 조건부 쓰기로 여러 인스턴스가 동시에 써도 덮어쓰지 않게 한다.
 */
function jsonStore<T>(options: { pathname: string; localFile: string; schema: z.ZodType<T>; empty: T; label: string }) {
  const { pathname, schema, empty, label } = options;
  const localPath = join(process.cwd(), "data", options.localFile);

  async function readBlob() {
    // Compressed downloads return a weak ETag that Blob rejects for conditional writes.
    const result = await get(pathname, { access: "private", useCache: false, headers: { "accept-encoding": "identity" } });
    if (!result) return { value: empty, etag: undefined };
    if (result.statusCode !== 200) throw new Error(`Blob ${label} is unavailable.`);
    return { value: schema.parse(await new Response(result.stream).json()), etag: result.blob.etag };
  }

  async function read(): Promise<T> {
    if (blobConnected()) return (await readBlob()).value;
    if (process.env.VERCEL) return empty;
    try {
      return schema.parse(JSON.parse(await readFile(localPath, "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return empty;
      throw error;
    }
  }

  // shortcut: 로컬 쓰기는 한 프로세스에서 직렬화합니다. 여러 인스턴스의 쓰기는 Blob에서 처리합니다.
  let localWrite: Promise<unknown> = Promise.resolve();

  async function update(change: (previous: T) => T): Promise<T> {
    if (blobConnected()) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const { value, etag } = await readBlob();
        const next = change(value);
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
              `${label} 저장소(Vercel Blob)에 쓰지 못했습니다. Vercel 프로젝트의 Blob 저장소 연결과 BLOB_READ_WRITE_TOKEN 권한을 확인해 주세요. 원인: ${error instanceof Error ? error.message : String(error)}`,
              { cause: error },
            );
          }
        }
      }
    }
    if (process.env.VERCEL) {
      throw new SnapshotStorageError(`운영 환경에 ${label} 저장소가 연결되지 않았습니다. Vercel 프로젝트에 Private Blob 저장소를 연결하고 BLOB_READ_WRITE_TOKEN을 등록해 주세요.`);
    }

    const saved = localWrite.then(async () => {
      const next = change(await read());
      const tempPath = join(process.cwd(), "data", `.tmp-${randomUUID()}.json`);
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

  return { read, update };
}

const snapshotStore = jsonStore<Snapshot>({
  pathname: "contest-radar/snapshot-v1.json", localFile: ".snapshot.json", schema: snapshotSchema, empty: emptySnapshot, label: "공고",
});
export const readSnapshot = snapshotStore.read;
export const updateSnapshot = snapshotStore.update;

export { jsonStore };
