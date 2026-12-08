"use server";

import { updateTag } from "next/cache";
import { cookies } from "next/headers";
import { after } from "next/server";
import { ZodError } from "zod";
import { createManagerSession, managerCookie, managerSessionSeconds, managerSigningKey, secretsMatch, validManagerSession } from "../../lib/auth";
import { materialMaxBytes, materialRoutePrefix, maxPickleBytes, supplementarySchema } from "../../lib/contests";
import { allowedMaterial, saveMaterial, selectedMaterial } from "../../lib/materials";
import { applySupplement, ContestMissingError, contestKey, mergePickle, parsePicklePayload, planPickleImport, visibleContests, type ImportPlan } from "../../lib/pickle";
import { notifyLater } from "../../lib/push-send";
import { contestsTag } from "../../lib/site";
import { readSnapshot, SnapshotStorageError, updateSnapshot } from "../../lib/store";

type Result = { message: string; success?: boolean };

async function hasSession() {
  return validManagerSession(managerSigningKey(), (await cookies()).get(managerCookie)?.value);
}

export async function signIn(_previous: Result, form: FormData): Promise<Result> {
  const key = process.env.ADMIN_SECRET;
  const sessionKey = managerSigningKey();
  const entered = form.get("adminKey");
  if (!key || !sessionKey) return { message: "관리자 인증이 설정되어 있지 않습니다." };
  if (typeof entered !== "string" || !secretsMatch(key, entered)) return { message: "관리자 비밀번호를 확인해 주세요." };
  (await cookies()).set(managerCookie, createManagerSession(sessionKey), {
    httpOnly: true,
    secure: Boolean(process.env.VERCEL),
    sameSite: "strict",
    maxAge: managerSessionSeconds,
    path: "/manage",
  });
  return { message: "로그인했습니다.", success: true };
}

export async function signOut() {
  (await cookies()).set(managerCookie, "", { maxAge: 0, path: "/manage" });
}

export async function importPickle(_previous: Result, form: FormData): Promise<Result> {
  if (!await hasSession()) return { message: "관리 화면에 다시 로그인해 주세요." };
  const input = form.get("pickleJson");
  if (typeof input !== "string" || !input.trim()) return { message: "피클이 보내 준 JSON을 붙여넣어 주세요." };
  if (Buffer.byteLength(input, "utf8") > maxPickleBytes) return { message: "한 번에 64KB까지 등록할 수 있습니다." };

  let value: unknown;
  try {
    const json = input.trim().replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/, "");
    value = JSON.parse(json);
  } catch {
    return { message: "JSON 형식을 확인해 주세요." };
  }

  try {
    const batch = parsePicklePayload(value);
    let plan: ImportPlan | undefined;
    const saved = await updateSnapshot((snapshot) => {
      plan = planPickleImport(snapshot, batch);
      return plan.accepted.length ? mergePickle(snapshot, plan.accepted, new Date()) : snapshot;
    });
    updateTag(contestsTag);
    if (plan!.created) after(notifyLater(visibleContests(saved)));
    const { created, updated, duplicates } = plan!;
    const parts = [`새 공고 ${created}건`, `기존 공고 갱신 ${updated}건`];
    if (duplicates.length) parts.push(`중복으로 건너뜀 ${duplicates.length}건(${duplicates.map((item) => item.title).slice(0, 3).join(", ")}${duplicates.length > 3 ? " 외" : ""})`);
    return { message: `${parts.join(" · ")}을 반영했습니다.`, success: created + updated > 0 };
  } catch (error) {
    if (error instanceof ZodError) {
      const issue = error.issues[0];
      return { message: `${issue.path.map((part) => typeof part === "number" ? `${part + 1}번째 공고` : String(part)).join(" · ") || "공고 목록"} 입력을 확인해 주세요. ${issue.message}` };
    }
    console.error("Could not import Pickle notices.", error);
    if (error instanceof SnapshotStorageError) return { message: error.message };
    return { message: "공고를 저장하지 못했습니다. 다시 시도해 주세요." };
  }
}

export async function saveSupplement(_previous: Result, form: FormData): Promise<Result> {
  if (!await hasSession()) return { message: "관리 화면에 다시 로그인해 주세요." };
  const key = form.get("contestKey");
  if (typeof key !== "string" || !/^[a-f0-9]{32}$/.test(key)) return { message: "공고를 선택해 주세요." };

  const input = Object.fromEntries(["summary", "note", "eligibility", "applyUrl", "posterUrl"].flatMap((field) => {
    const value = form.get(field);
    return typeof value === "string" && value.trim() ? [[field, value.trim()]] : [];
  }));
  const fileLabel = String(form.get("fileLabel") ?? "").trim();
  const fileUrl = String(form.get("fileUrl") ?? "").trim();
  const upload = selectedMaterial(form.get("materialFile"));
  if (upload && fileUrl) return { message: "한 번에 파일이나 자료 URL 중 하나를 추가해 주세요." };
  if (upload && (upload.size === 0 || upload.size > materialMaxBytes)) return { message: "1바이트 이상 3MB 이하의 파일을 선택해 주세요." };
  const checked = supplementarySchema.safeParse({
    ...input,
    ...(!upload && (fileLabel || fileUrl) ? { attachments: [{ label: fileLabel, url: fileUrl }] } : {}),
  });
  if (!checked.success || fileLabel.length > 180) return { message: "입력 길이와 링크를 확인해 주세요. URL 자료는 이름을 함께 입력해야 합니다." };
  if (!Object.keys(checked.data).length && !upload) return { message: "보완할 내용을 입력해 주세요." };

  try {
    const supplement = checked.data;
    if (upload) {
      const bytes = new Uint8Array(await upload.arrayBuffer());
      const extension = allowedMaterial(upload.name, bytes);
      if (!extension) return { message: "파일 내용과 확장자를 확인해 주세요. PDF·한글·오피스·이미지·ZIP을 지원합니다." };
      if (!visibleContests(await readSnapshot()).some((item) => contestKey(item.url) === key)) {
        return { message: "공고를 다시 선택해 주세요." };
      }
      const materialKey = await saveMaterial(bytes, extension);
      supplement.attachments = [{ label: fileLabel || upload.name.slice(0, 180), url: materialRoutePrefix + materialKey }];
    }
    await updateSnapshot((snapshot) => applySupplement(snapshot, key, supplement));
    updateTag(contestsTag);
    return { message: "공고에 보완 내용을 저장했습니다.", success: true };
  } catch (error) {
    if (error instanceof ContestMissingError) return { message: "공고를 다시 선택해 주세요." };
    console.error("Could not save contest supplement.", error);
    if (error instanceof SnapshotStorageError) return { message: error.message };
    return { message: "보완 내용을 저장하지 못했습니다. 공고와 첨부파일 개수를 확인해 주세요." };
  }
}
