import { Suspense } from "react";
import { connection } from "next/server";
import { parseBoardState } from "../lib/filters";
import { Board } from "./board";
import { Brand } from "./brand";
import { getContestsOrFallback } from "./data";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function Home({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <a className="skip-link" href="#listings">공고 탐색으로 건너뛰기</a>
      <Suspense fallback={<BoardSkeleton />}>
        <BoardLoader searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** 정적 셸 뒤에서 스트리밍되는 부분: 주소의 필터 상태와 (캐시된) 공고 목록을 읽어 화면을 그린다. */
async function BoardLoader({ searchParams }: { searchParams: SearchParams }) {
  const initial = parseBoardState(await searchParams);
  await connection();
  const { contests, readFailed } = await getContestsOrFallback();
  return (
    <Board contests={contests.map(({ source: _source, ...contest }) => contest)} nowIso={new Date().toISOString()}
      readFailed={readFailed} initial={initial} />
  );
}

function BoardSkeleton() {
  return (
    <div aria-busy="true" aria-label="공고를 불러오는 중">
      <header className="app-bar">
        <div className="app-bar-inner page"><Brand /></div>
      </header>
      <main className="page main">
        <div className="hero skeleton-hero">
          <div className="skeleton skeleton-line" style={{ width: "40%" }} />
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-line" style={{ width: "70%" }} />
        </div>
        <div className="skeleton skeleton-toolbar" />
        <ul className="card-grid" role="list">
          {Array.from({ length: 8 }, (_, index) => (
            <li key={index}><div className="card skeleton-card"><div className="skeleton skeleton-media" /><div className="card-body">
              <div className="skeleton skeleton-line" style={{ width: "35%" }} />
              <div className="skeleton skeleton-line" />
              <div className="skeleton skeleton-line" style={{ width: "60%" }} />
            </div></div></li>
          ))}
        </ul>
      </main>
    </div>
  );
}
