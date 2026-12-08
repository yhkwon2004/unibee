"use client";

import { useActionState, useDeferredValue, useState } from "react";
import { materialExtensions, maxPickleBytes, type Contest } from "../../lib/contests";
import { picklePrompt } from "../../lib/pickle-prompt";
import { Icon } from "../ui/icons";
import { importPickle, saveSupplement, signIn } from "./actions";

const initial = { message: "" };
type EditableContest = Pick<Contest, "title" | "organizer" | "eligibility" | "summary" | "note" | "applyUrl" | "posterUrl" | "attachments"> & {
  key: string; missing: string[]; closed: boolean;
};

function Feedback({ message, success }: { message: string; success?: boolean }) {
  return <p className="feedback" data-success={success ?? false} aria-live="polite">{message}</p>;
}

export function Login() {
  const [result, action, pending] = useActionState(signIn, initial);
  return (
    <form action={action} className="surface manage-login">
      <div className="empty-art" aria-hidden="true"><Icon name="settings" size={32} /></div>
      <h1>관리자 로그인</h1>
      <p className="muted">공고 등록·보완은 운영자만 할 수 있어요. 피클이 로그인 화면을 만나면 브라우저를 넘겨받아 입력하세요.</p>
      <label className="text-field">
        <span>관리자 비밀번호</span>
        <input name="adminKey" type="password" autoComplete="current-password" required maxLength={256} />
      </label>
      <button className="button button-filled" disabled={pending}>{pending ? "확인 중" : "로그인"}</button>
      <Feedback {...result} />
    </form>
  );
}

export function PicklePrompt({ siteUrl }: { siteUrl: string }) {
  const text = picklePrompt(siteUrl);
  const [copied, setCopied] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("요청문을 복사했어요. 피클에 붙여넣고 웹 작업을 승인하세요.");
    } catch {
      setCopied("복사하지 못했어요. 아래 글을 직접 선택해 복사하세요.");
    }
  }
  return (
    <section className="surface manage-card manage-prompt" aria-labelledby="prompt-heading">
      <header className="manage-card-head">
        <div>
          <h2 id="prompt-heading">피클에게 맡기기</h2>
          <p className="muted">피클이 <a className="text-link" href="/llms.txt" target="_blank">llms.txt</a>에서 기존 공고를 확인하고, 새 공고만 올리며 빈 항목은 채웁니다. 피클 예약 작업으로 매일 반복할 수 있어요.</p>
        </div>
        <button type="button" className="button button-tonal" onClick={copy}><Icon name="copy" size={18} />요청문 복사</button>
      </header>
      <details className="prompt-preview">
        <summary>요청문 보기</summary>
        <pre tabIndex={0}>{text}</pre>
      </details>
      <Feedback message={copied} success={copied.startsWith("요청문")} />
      <ul className="link-list">
        <li><a className="text-link" href="/api/pickle/contests?missing=1" target="_blank">보완이 필요한 공고 JSON <Icon name="open" size={14} /></a></li>
        <li><a className="text-link" href="https://pickle.com/help/tasks/scheduled?lang=kr" target="_blank" rel="noopener noreferrer">피클 예약 작업 도움말 <Icon name="open" size={14} /></a></li>
      </ul>
    </section>
  );
}

export function PickleImport() {
  const [result, action, pending] = useActionState(importPickle, initial);
  const [payload, setPayload] = useState("");
  const [fileFeedback, setFileFeedback] = useState<{ message: string; success?: boolean }>(initial);
  const preview = (() => {
    const text = payload.trim().replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/, "");
    if (!text) return "";
    try {
      const value: unknown = JSON.parse(text);
      const list = Array.isArray(value) ? value : (value as { contests?: unknown })?.contests;
      return Array.isArray(list) ? `공고 ${list.length}건을 읽었어요.` : "contests 배열을 찾지 못했어요.";
    } catch {
      return "JSON 형식이 아직 완전하지 않아요.";
    }
  })();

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
    <form action={action} className="surface manage-card" aria-labelledby="import-heading">
      <header className="manage-card-head">
        <div>
          <h2 id="import-heading">피클 JSON 등록</h2>
          <p className="muted">피클 AI에서 받은 파일을 열거나 응답을 붙여넣고 공고를 반영하세요. 같은 원문은 갱신되고, 제목·마감일이 같은 다른 주소의 공고는 중복으로 건너뜁니다.</p>
        </div>
      </header>
      <label className="file-field">
        <Icon name="download" size={18} /><span>JSON 파일 열기</span>
        <input type="file" accept=".json,application/json" onChange={loadJsonFile} disabled={pending} />
      </label>
      <Feedback {...fileFeedback} />
      <label className="text-field">
        <span>피클 응답</span>
        <textarea name="pickleJson" rows={9} required value={payload} onChange={(event) => setPayload(event.target.value)}
          spellCheck={false} placeholder={'{"contests":[{"title":"공고명","organizer":"주최기관","url":"https://…","endsAt":"YYYY-MM-DD"}]}'} />
        {preview && <small className="field-hint">{preview}</small>}
      </label>
      <div className="form-submit">
        <button className="button button-filled" disabled={pending}>{pending ? "등록 중" : "공고 반영"}</button>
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
      {item.missing.length > 0 && (
        <p className="missing-list">보완 필요: {item.missing.map((label) => <span key={label} className="tag tag-warn">{label}</span>)}</p>
      )}
      <p className="muted">입력한 항목만 갱신합니다. 비워 둔 항목은 기존 값을 사용합니다.</p>
      <label className="text-field"><span>공고 내용</span><textarea {...field("summary")} rows={4} maxLength={1500} placeholder={item.summary ?? "공모 주제, 활동 내용, 시상 안내 등"} /></label>
      <label className="text-field"><span>추가 안내</span><textarea {...field("note")} rows={3} maxLength={1500} placeholder={item.note ?? "공고 내용 아래에 표시할 안내"} /></label>
      <div className="field-row">
        <label className="text-field"><span>참가 조건</span><input {...field("eligibility")} maxLength={240} placeholder={item.eligibility ?? "학적, 연령, 팀 구성 등"} /></label>
        <label className="text-field"><span>신청 페이지 URL</span><input {...field("applyUrl")} type="url" maxLength={2048} placeholder={item.applyUrl ?? "https://"} /></label>
      </div>
      <label className="text-field"><span>포스터 이미지 URL</span><input {...field("posterUrl")} type="url" maxLength={2048} placeholder={item.posterUrl ?? "https://"} /></label>
      <fieldset className="fieldset">
        <legend>관련 자료 추가</legend>
        {item.attachments.length > 0 && <ul className="link-list">{item.attachments.map((file) => (
          <li key={file.url}><a className="text-link" href={file.url} target="_blank" rel="noopener noreferrer">{file.label} <Icon name="open" size={14} /></a></li>
        ))}</ul>}
        <div className="field-row">
          <label className="text-field"><span>자료 이름</span><input {...field("fileLabel")} maxLength={180} placeholder="신청서 PDF" /></label>
          <label className="text-field"><span>자료 URL</span><input {...field("fileUrl")} type="url" maxLength={2048} placeholder="https://" /></label>
        </div>
        <label className="text-field"><span>자료 파일</span><input type="file" name="materialFile" accept={materialExtensions.map((extension) => "." + extension).join(",")} aria-describedby="material-help" /></label>
        <p id="material-help" className="muted">URL이나 파일 중 하나를 추가하세요. 파일은 최대 3MB이며 공고 상세에 공개됩니다.</p>
      </fieldset>
      <div className="form-submit">
        <button className="button button-filled" disabled={pending}>{pending ? "저장 중" : "보완 내용 저장"}</button>
        <Feedback {...result} />
      </div>
    </form>
  );
}

export function ContestEditor({ contests }: { contests: EditableContest[] }) {
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const term = useDeferredValue(query.normalize("NFKC").trim().toLocaleLowerCase("ko"));
  const options = contests.filter((contest) =>
    (!onlyMissing || (contest.missing.length > 0 && !contest.closed)) &&
    (!term || `${contest.title} ${contest.organizer}`.normalize("NFKC").toLocaleLowerCase("ko").includes(term)));
  const item = contests.find((contest) => contest.key === selected);
  return (
    <section className="surface manage-card manage-editor" aria-labelledby="editor-heading">
      <header className="manage-card-head">
        <div>
          <h2 id="editor-heading">공고 보완</h2>
          <p className="muted">공고를 골라 요약·포스터·자료를 덧붙입니다. 피클도 이 화면에서 같은 작업을 할 수 있어요.</p>
        </div>
      </header>
      <div className="field-row">
        <label className="text-field"><span>공고 찾기</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="제목, 주최기관" />
        </label>
        <label className="chip chip-standalone">
          <input type="checkbox" checked={onlyMissing} onChange={(event) => setOnlyMissing(event.target.checked)} />
          <span className="chip-check" aria-hidden="true"><Icon name="check" size={16} /></span>
          <span className="chip-label">보완 필요만</span>
        </label>
      </div>
      <label className="text-field"><span>수정할 공고 ({options.length}건)</span>
        <select value={selected} onChange={(event) => setSelected(event.target.value)}>
          <option value="">공고를 선택하세요</option>
          {options.map((contest) => (
            <option key={contest.key} value={contest.key}>
              {contest.closed ? "[마감] " : ""}{contest.title} · {contest.organizer}{contest.missing.length ? ` · 보완 ${contest.missing.length}` : ""}
            </option>
          ))}
        </select>
      </label>
      {item && <Fields key={item.key} item={item} />}
    </section>
  );
}
