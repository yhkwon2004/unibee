"use client";

import { useActionState, useState } from "react";
import { materialExtensions, maxPickleBytes, type Contest } from "../../lib/contests";
import { importPickle, saveSupplement, signIn } from "./actions";

const initial = { message: "" };
type EditableContest = Pick<Contest, "title" | "organizer" | "eligibility" | "summary" | "note" | "applyUrl" | "posterUrl" | "attachments"> & { key: string };

function Feedback({ message, success }: { message: string; success?: boolean }) {
  return <p className={success ? "manage-feedback success" : "manage-feedback"} aria-live="polite">{message}</p>;
}

export function Login() {
  const [result, action, pending] = useActionState(signIn, initial);
  return (
    <form action={action} className="manage-card manage-login">
      <h1>관리자 로그인</h1>
      <label>관리자 비밀번호<input name="adminKey" type="password" autoComplete="current-password" required maxLength={256} /></label>
      <button className="manage-button" disabled={pending}>로그인</button>
      <Feedback {...result} />
    </form>
  );
}

export function PickleImport() {
  const [result, action, pending] = useActionState(importPickle, initial);
  const [payload, setPayload] = useState("");
  const [fileFeedback, setFileFeedback] = useState<{ message: string; success?: boolean }>(initial);

  async function loadJsonFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    event.currentTarget.value = "";
    if (file.size === 0 || file.size > maxPickleBytes) {
      setFileFeedback({ message: "비어 있지 않은 64KB 이하의 JSON 파일을 선택해 주세요." });
      return;
    }
    try {
      setPayload(await file.text());
      setFileFeedback({ message: `${file.name}을(를) 불러왔습니다.`, success: true });
    } catch {
      setFileFeedback({ message: "파일을 읽지 못했습니다. 다시 선택해 주세요." });
    }
  }

  return (
    <form action={action} className="manage-card manage-import" aria-labelledby="import-heading">
      <header className="manage-card-heading">
        <h2 id="import-heading">피클 JSON 등록</h2>
        <p className="manage-note">피클 AI에서 받은 파일을 열거나 응답을 붙여넣고 공고를 반영하세요.</p>
      </header>
      <label>JSON 파일 <input type="file" accept=".json,application/json" onChange={loadJsonFile} disabled={pending} /></label>
      <Feedback {...fileFeedback} />
      <label>피클 응답
        <textarea name="pickleJson" rows={8} required value={payload} onChange={(event) => setPayload(event.target.value)}
          placeholder={'{"contests":[{"title":"공고명","organizer":"주최기관","url":"https://…","endsAt":"YYYY-MM-DD"}]}'}
        />
      </label>
      <div className="manage-submit">
        <button className="manage-button" disabled={pending}>{pending ? "등록 중" : "공고 반영"}</button>
        <Feedback {...result} />
      </div>
    </form>
  );
}

function Fields({ item }: { item: EditableContest }) {
  const [result, action, pending] = useActionState(saveSupplement, initial);
  const [values, setValues] = useState<Record<string, string>>({});
  function field(name: string) {
    return {
      name,
      value: values[name] ?? "",
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const value = event.currentTarget.value;
        setValues((previous) => ({ ...previous, [name]: value }));
      },
    };
  }

  return (
    <form action={action} className="manage-fields">
      <input type="hidden" name="contestKey" value={item.key} />
      <p className="manage-note">입력한 항목만 갱신합니다. 비워 둔 항목은 기존 값을 사용합니다.</p>
      <label>공고 내용<textarea {...field("summary")} rows={4} maxLength={1500} placeholder={item.summary ?? "공모 주제, 활동 내용, 시상 안내 등"} /></label>
      <label>추가 안내<textarea {...field("note")} rows={3} maxLength={1500} placeholder={item.note ?? "공고 내용 아래에 표시할 안내"} /></label>
      <div className="manage-field-row">
        <label>참가 조건<input {...field("eligibility")} maxLength={240} placeholder={item.eligibility ?? "학적, 연령, 팀 구성 등"} /></label>
        <label>신청 페이지 URL<input {...field("applyUrl")} type="url" maxLength={2048} placeholder={item.applyUrl ?? "https://"} /></label>
      </div>
      <label>포스터 이미지 URL<input {...field("posterUrl")} type="url" maxLength={2048} placeholder={item.posterUrl ?? "https://"} /></label>
      <fieldset className="manage-files">
        <legend>관련 자료 추가</legend>
        {item.attachments.length > 0 && <ul>{item.attachments.map((file) => (
          <li key={file.url}><a href={file.url} target="_blank" rel="noopener noreferrer">{file.label} ↗</a></li>
        ))}</ul>}
        <div className="manage-field-row">
          <label>자료 이름<input {...field("fileLabel")} maxLength={180} placeholder="신청서 PDF" /></label>
          <label>자료 URL<input {...field("fileUrl")} type="url" maxLength={2048} placeholder="https://" /></label>
        </div>
        <label>자료 파일<input type="file" name="materialFile" accept={materialExtensions.map((extension) => "." + extension).join(",")} aria-describedby="material-help" /></label>
        <p id="material-help" className="manage-note">URL이나 파일 중 하나를 추가하세요. 파일은 최대 3MB이며 공고 상세에 공개됩니다.</p>
      </fieldset>
      <div className="manage-submit">
        <button className="manage-button" disabled={pending}>{pending ? "저장 중" : "보완 내용 저장"}</button>
        <Feedback {...result} />
      </div>
    </form>
  );
}

export function ContestEditor({ contests }: { contests: EditableContest[] }) {
  const [selected, setSelected] = useState("");
  const item = contests.find((contest) => contest.key === selected);
  return (
    <section className="manage-card" aria-labelledby="editor-heading">
      <h2 id="editor-heading">공고 보완</h2>
      <label>수정할 공고
        <select value={selected} onChange={(event) => setSelected(event.target.value)}>
          <option value="">공고를 선택하세요</option>
          {contests.map((contest) => <option key={contest.key} value={contest.key}>{contest.title} · {contest.organizer}</option>)}
        </select>
      </label>
      {item && <Fields key={item.key} item={item} />}
    </section>
  );
}
