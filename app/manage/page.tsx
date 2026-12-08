import type { Metadata } from "next";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { managerCookie, managerSigningKey, validManagerSession } from "../../lib/auth";
import { contestStatus } from "../../lib/contests";
import { contestKey, missingFields, supplementLabels } from "../../lib/pickle";
import { siteUrl } from "../../lib/site";
import { Brand } from "../brand";
import { getContests } from "../data";
import { SiteFooter } from "../ui/footer";
import { Icon } from "../ui/icons";
import { signOut } from "./actions";
import { ContestEditor, Login, PickleImport, PicklePrompt } from "./forms";

export const metadata: Metadata = { title: "공고 관리", robots: { index: false, follow: false } };

export default function Manage() {
  return (
    <Suspense fallback={<ManageShell signedIn={false}><div className="surface manage-login skeleton" style={{ height: 240 }} /></ManageShell>}>
      <ManageContent />
    </Suspense>
  );
}

function ManageShell({ signedIn, children, year }: { signedIn: boolean; children: React.ReactNode; year?: number }) {
  return (
    <>
      <header className="app-bar">
        <div className="app-bar-inner page">
          <Brand />
          <div className="app-bar-actions">
            <a href="/" className="button button-text">공고 목록</a>
            {signedIn && <form action={signOut}><button className="button button-outlined button-small">로그아웃</button></form>}
          </div>
        </div>
      </header>
      <main className={`page main manage${signedIn ? "" : " manage-sign-in"}`}>{children}</main>
      {year && <SiteFooter year={year} />}
    </>
  );
}

const kst = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" });

async function ManageContent() {
  const signedIn = validManagerSession(managerSigningKey(), (await cookies()).get(managerCookie)?.value);
  await connection();
  const now = new Date();
  const year = Number(now.toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }).slice(0, 4));
  if (!signedIn) return <ManageShell signedIn={false} year={year}><Login /></ManageShell>;

  const { contests, pickleImportedAt } = await getContests();
  const editable = contests.map((item) => ({
    key: contestKey(item.url), title: item.title, organizer: item.organizer, eligibility: item.eligibility,
    summary: item.summary, note: item.note, applyUrl: item.applyUrl, posterUrl: item.posterUrl, attachments: item.attachments,
    missing: missingFields(item).map((field) => supplementLabels[field]),
    closed: contestStatus(item, now) === "마감",
  }));
  const open = contests.filter((item) => contestStatus(item, now) !== "마감").length;
  const needsWork = editable.filter((item) => !item.closed && item.missing.length > 0).length;
  const fromPickle = contests.filter((item) => item.id.startsWith("pickle-")).length;

  return (
    <ManageShell signedIn year={year}>
      <header className="manage-heading">
        <div>
          <p className="eyebrow"><Icon name="settings" size={16} />운영자 전용</p>
          <h1>공고 관리</h1>
        </div>
        <ul className="stats stats-compact" aria-label="공고 현황">
          <li><div className="stat"><strong>{contests.length}</strong><span>공개 공고</span></div></li>
          <li><div className="stat"><strong>{open}</strong><span>접수 중·예정</span></div></li>
          <li><div className="stat stat-urgent"><strong>{needsWork}</strong><span>보완 필요</span></div></li>
          <li><div className="stat"><strong>{fromPickle}</strong><span>피클 등록</span></div></li>
        </ul>
      </header>
      <p className="manage-meta">마지막 피클 반영: {pickleImportedAt ? kst.format(new Date(pickleImportedAt)) : "기록 없음"}</p>
      <div className="manage-grid">
        <PicklePrompt siteUrl={siteUrl} />
        <PickleImport />
        <ContestEditor contests={editable} />
      </div>
    </ManageShell>
  );
}
