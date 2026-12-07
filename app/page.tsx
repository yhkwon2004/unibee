import { emptySnapshot } from "../lib/contests";
import { visibleContests } from "../lib/pickle";
import { readSnapshot } from "../lib/store";
import { Board } from "./board";

export const dynamic = "force-dynamic";

export default async function Home() {
  let snapshot = emptySnapshot;
  let readFailed = false;
  try {
    snapshot = await readSnapshot();
  } catch (error) {
    readFailed = true;
    console.error("Could not read the contest snapshot.", error);
  }
  const contests = visibleContests(snapshot).map(({ source: _source, ...contest }) => contest);

  return (
    <>
      <a className="skip-link" href="#listings">공고 탐색으로 건너뛰기</a>
      <Board contests={contests} nowIso={new Date().toISOString()} readFailed={readFailed} />
    </>
  );
}
