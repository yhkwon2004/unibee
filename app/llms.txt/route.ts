import { connection } from "next/server";
import { showDate } from "../../lib/contests";
import { pickleCatalog, supplementLabels } from "../../lib/pickle";
import { siteDescription, siteName, siteUrl } from "../../lib/site";
import { getContests } from "../data";

/**
 * AI 에이전트(피클 등)를 위한 안내문(llms.txt 관례). 사이트 소개, 공고를 올리는 방법,
 * 이미 올라간 공고 목록과 비어 있는 항목을 사람이 읽을 수 있는 마크다운으로 준다.
 */
export async function GET() {
  await connection();
  const now = new Date();
  const { contests, pickleImportedAt } = await getContests();
  const catalog = pickleCatalog(contests, now);
  const rows = catalog.map((item) => {
    const missing = item.missing.map((field) => supplementLabels[field]).join(", ");
    return `- ${item.title} | ${item.organizer} | 마감 ${showDate(item.endsAt)} (${item.status}) | ${item.url}${missing ? ` | 보완 필요: ${missing}` : ""}`;
  });

  const body = `# ${siteName}

> ${siteDescription}

공고는 공개 갤러리(${siteUrl}/)와 마감 캘린더에 표시됩니다.

## 피클(AI)이 공고를 이어서 올리는 방법

1. 아래 "이미 올라간 공고" 목록을 먼저 확인합니다. 같은 원문 URL이 있거나 제목과 마감일이 같은 공고는 새로 올리지 않습니다.
2. 대학생·대학원생·일반인이 참여할 수 있는 국내 공모전·경연대회·교육 공고를 주최기관 원문에서 찾아 확인합니다. 공고명이나 접수 마감일을 확인할 수 없으면 제외합니다.
3. ${siteUrl}/manage 의 "피클 JSON 등록"에 JSON을 붙여넣고 "공고 반영"을 누릅니다. 로그인 화면이 나오면 사용자에게 브라우저를 넘깁니다.
4. 이미 있는 공고의 빈 항목(보완 필요)은 같은 url로 JSON에 넣어 보내면 빈 칸만 채워집니다. 관리 화면의 "공고 보완"에서 직접 고칠 수도 있습니다.

토큰이 있는 자동화는 \`POST ${siteUrl}/api/pickle/import\` (Authorization: Bearer 토큰)로 같은 JSON을 보내고,
기존 공고 보완은 \`POST ${siteUrl}/api/pickle/supplement\` 에 \`{"supplements":[{"url":"원문 URL","summary":"…"}]}\` 형식으로 보냅니다.
기계가 읽는 목록은 \`GET ${siteUrl}/api/pickle/contests\` (빈 항목만: \`?missing=1\`)입니다.

## JSON 형식

날짜는 YYYY-MM-DD, 시간이 확인되면 한국시간 YYYY-MM-DDTHH:mm:ss. 한 번에 최대 30건, 64KB.
audiences는 "대학생", "대학원생", "일반인" 중 해당하는 값. category는 "기획·아이디어", "데이터·IT", "영상·디자인", "학술·논문", "인문·사회", "교육", "기타" 중 하나.
posterUrl은 공식 포스터를 바로 여는 HTTPS 이미지 주소일 때만 넣습니다. 확인되지 않은 선택 항목은 뺍니다.
publishedOn에는 원문에 적힌 게시일을 넣습니다. 갤러리 기본 정렬("새로 올린 순")이 게시일 최신순으로 보여 주고, 게시일이 없으면 목록 뒤로 밀립니다.

\`\`\`json
{"contests":[{"title":"공고명","organizer":"주최기관","url":"공고 원문 URL","endsAt":"2027-01-31","startsAt":"2027-01-02","publishedOn":"2027-01-02","category":"기획·아이디어","audiences":["대학생"],"eligibility":"참가 자격","summary":"공고 요약","applyUrl":"신청 URL","posterUrl":"https://…/poster.jpg","attachments":[{"label":"신청서","url":"자료 URL"}]}]}
\`\`\`

## 이미 올라간 공고 (${catalog.length}건, 마감 후 7일 이내)

마지막 피클 반영: ${pickleImportedAt ?? "기록 없음"}

${rows.join("\n")}
`;
  return new Response(body, { headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "public, max-age=0, s-maxage=60" } });
}
