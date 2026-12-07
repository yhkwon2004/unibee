import type { Metadata } from "next";
import { cookies } from "next/headers";
import { managerCookie, managerSigningKey, validManagerSession } from "../../lib/auth";
import { contestKey, visibleContests } from "../../lib/pickle";
import { readSnapshot } from "../../lib/store";
import { Brand } from "../brand";
import { signOut } from "./actions";
import { ContestEditor, Login, PickleImport } from "./forms";

export const metadata: Metadata = { title: "공고 관리 | 유니비", robots: { index: false, follow: false } };

export default async function Manage() {
  const hasSession = validManagerSession(managerSigningKey(), (await cookies()).get(managerCookie)?.value);
  const snapshot = hasSession ? await readSnapshot() : null;
  const contests = snapshot ? visibleContests(snapshot) : [];
  return (
    <>
      <header className="site-header">
        <div className="shell header-inner">
          <Brand />
          <div className="manage-header-actions">
            <a href="/" className="header-action">공고 목록</a>
            {hasSession && <form action={signOut}><button className="header-action">로그아웃</button></form>}
          </div>
        </div>
      </header>
      <main className={`shell manage${snapshot ? "" : " manage-sign-in"}`}>
        {snapshot ? (
          <>
            <header className="manage-heading">
              <h1>공고 관리</h1>
              <p>공개 공고 <strong>{contests.length}건</strong></p>
            </header>
            <div className="manage-grid">
              <ContestEditor contests={contests.map(({ url, title, organizer, eligibility, summary, note, applyUrl, posterUrl, attachments }) => ({
                key: contestKey(url), title, organizer, eligibility, summary, note, applyUrl, posterUrl, attachments,
              }))} />
              <PickleImport />
            </div>
          </>
        ) : <Login />}
      </main>
    </>
  );
}
