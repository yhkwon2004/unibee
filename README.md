# 유니비

대학생, 대학원생, 일반인이 참여할 수 있는 공모전과 경연대회 웹앱입니다. 갤러리에서 공고 포스터, 모집 요약, 참가 대상, 마감일을 확인합니다. 카드의 하트로 관심 공고를 표시하면 브라우저(localStorage)에 저장되고, 마감 캘린더에는 좋아요한 공고만 한국시간 접수 마감일로 표시되며 날짜를 선택하면 상세와 포스터가 나옵니다. 두 화면에서 검색과 필터, 정렬을 사용할 수 있습니다. 분야는 체크박스로 여러 개를 함께 고를 수 있고(고른 것이 없으면 전체 분야), 바로 옆의 **원광대**·**한양대** 체크박스를 켜면 그 학교가 주최·주관한 공고만 남습니다(분야 선택과 AND, 두 학교를 함께 켜면 합집합). 원광대·한양대 공고 카드에는 학교 색 배지(`원광대`·`한양대`)가 붙습니다.

## 로컬 개발

Node.js 22에서 프로젝트 폴더를 열고 실행합니다.

```powershell
npm ci
npm run refresh
npm run dev
```

[로컬 웹앱](http://localhost:3000)을 엽니다. 초기 등록 공고는 `data/contests.json`에서 읽습니다. 수집 명령은 공개 출처를 조회해 `data/.snapshot.json`을 갱신합니다. 자동 수집 파일은 Git에서 제외됩니다.

`npm test`는 정렬, 한국시간 마감 처리, 출처 파싱과 갱신, 피클 중복 처리·보완, 주소 상태와 캘린더 내보내기를 검사합니다. `npm run typecheck`는 타입을 검사하고 `npm run build`는 배포용 빌드를 만듭니다.

## 공고와 링크 추가

`data/contests.json`에 고유한 `id`, 제목, 주최기관, 분야, 참가 대상, 마감일과 원문 주소를 입력합니다. 날짜는 `2026-12-18`, 시간이 있으면 `2026-12-18T18:00:00` 형식의 한국시간을 입력합니다. 공고일이 확인되면 `publishedOn`을 채웁니다.

새 공고는 배열 **맨 앞(맨 위)**에 넣습니다. 갤러리의 기본 정렬인 **새로 올린 순**은 공고일이 최근인 공고를 먼저 보여 주고, 공고일이 같은 날이면 이 배열에 올린 차례(앞쪽일수록 최근)를 그대로 지킵니다. 공고일이 없는 옛 공고는 뒤에 모입니다.

| 필드 | 화면에 표시되는 정보 |
| --- | --- |
| `url` | 주최기관 공고 원문 |
| `applyUrl` | 공식 신청 페이지 |
| `attachments` | 공고문, 신청서 등 `label`과 `url`로 연결한 자료 |
| `audiences`, `eligibility` | 대상 필터에 쓸 분류와 실제 참가 조건 |

자료는 원본 주소로 연결합니다. 기관이 파일을 신청 페이지 내부에서만 제공하는 경우 원문 링크에서 확인할 수 있습니다.

공고 관리의 **관련 자료 추가**에서 자료 URL이나 최대 3MB 파일을 등록할 수 있습니다. PDF, 한글, 오피스 문서, JPG·PNG, ZIP을 지원합니다. 등록된 파일은 선택한 공고의 상세에서 공개 다운로드할 수 있습니다.

## 피클 AI가 공고를 이어서 올리기

피클은 먼저 기존 공고를 확인하고, **새 공고만 올리며 기존 공고의 빈 항목은 채웁니다.** 기존처럼 관리 화면에서 직접 등록·보완하는 방식도 그대로 쓸 수 있습니다.

1. [운영 공고 관리](https://contest-radar-tau.vercel.app/manage)에 로그인하고 **피클에게 맡기기 → 요청문 복사**를 누릅니다. 요청문은 `lib/pickle-prompt.ts`에 있습니다.
2. 피클에 붙여넣고 웹 작업을 승인합니다. [피클에서 웹 작업 맡기기](https://www.pickle.com/help/tasks/delegate)
3. 피클은 [`/llms.txt`](https://contest-radar-tau.vercel.app/llms.txt)에서 이미 올라간 공고와 **보완 필요** 항목을 읽고, 새 공고와 보완 내용을 JSON으로 만듭니다.
4. 로그인이 필요하면 피클의 브라우저를 넘겨받아 관리자 비밀번호를 입력한 뒤 작업을 넘겨줍니다. [피클 브라우저 넘겨받기](https://www.pickle.com/help/tasks/take-over-browser)
5. 피클이 **피클 JSON 등록**에 붙여넣고 **공고 반영**을 누르면 `새 공고 N건 · 기존 공고 갱신 N건 · 중복으로 건너뜀 N건`이 표시됩니다.
6. 기존 공고를 직접 고칠 때는 **공고 보완**에서 제목을 검색하거나 **보완 필요만**을 켜고 필요한 항목만 저장합니다.

피클의 예약 작업으로 같은 요청을 매일 반복할 수 있습니다. [피클 예약 작업 도움말](https://pickle.com/help/tasks/scheduled?lang=kr)

중복 처리 규칙

| 경우 | 동작 |
| --- | --- |
| 원문 URL이 같은 공고(추적 파라미터·`#` 무시) | 기존 공고 갱신. 직접 등록한 공고는 빈 항목만 채움 |
| 원문 URL은 다르지만 제목(공백·기호 무시)과 마감일이 같은 공고 | 다른 사이트에 옮겨 실린 중복으로 보고 건너뜀 |
| 그 밖의 공고 | 새 공고로 공개 |

### 피클·자동화용 API

| 경로 | 인증 | 설명 |
| --- | --- | --- |
| `GET /llms.txt` | 없음 | AI 에이전트용 안내문과 기존 공고 목록(마크다운) |
| `GET /api/pickle/contests` | 없음 | 기존 공고 목록 JSON. `?missing=1` 보완 필요만, `?all=1` 마감 공고 포함 |
| `POST /api/pickle/import` | Bearer `PICKLE_INGEST_TOKEN` | 새 공고 등록·갱신. 응답에 `created`, `updated`, `duplicates` |
| `POST /api/pickle/supplement` | Bearer `PICKLE_INGEST_TOKEN` | 기존 공고 보완. `{"supplements":[{"url":"원문 URL","summary":"…"}]}` (`url` 대신 목록의 `key`도 가능) |

`Content-Type: application/json`을 사용합니다. 요청당 최대 30건, 64KB입니다. 공고 등록에는 제목(`title`), 주최기관(`organizer`), 원문(`url`), 접수 마감(`endsAt`)이 필수이며 형식은 아래와 같습니다.

```json
{"contests":[{"title":"공고명","organizer":"주최기관","url":"공고 원문 URL","endsAt":"마감일","startsAt":"시작일","publishedOn":"게시일","category":"기획·아이디어","audiences":["대학생"],"eligibility":"참가 자격","summary":"공고 요약","applyUrl":"신청 URL","posterUrl":"포스터 이미지 URL","attachments":[{"label":"신청서","url":"자료 URL"}]}]}
```

보완에서는 `summary`, `note`, `eligibility`, `applyUrl`, `posterUrl`, `attachments`만 바꿀 수 있고 제목·마감일은 바꾸지 않습니다. 저장 후 공개 목록 캐시를 바로 무효화하므로 갤러리에 즉시 반영됩니다.

## 앱 설치와 알림

- **앱 설치(PWA)**: 상단 종 아이콘 → "앱으로 설치". 안드로이드·PC 크롬/엣지는 바로 설치되고, 아이폰은 Safari 공유 → 홈 화면에 추가로 설치한다.
- **알림(웹 푸시)**: 같은 화면에서 켠다. 고른 분야의 새 공고, 하트한 공고의 마감 전날·당일(매일 아침 수집 때) 알림을 보낸다. 아이폰은 홈 화면에 설치한 앱에서만 받을 수 있다.
  - 새 공고 알림은 피클 업로드, 관리 화면 등록, 매일 자동 수집 뒤에 보낸다. 처음 한 번은 기준만 잡고 알리지 않는다.
  - 구독은 알려진 브라우저 푸시 서비스 주소만 받고, 404·410으로 사라진 구독은 자동으로 지운다. 구독 정보는 공고와 같은 Private Blob(`contest-radar/push-v1.json`)에 둔다.
  - 필요한 환경 변수: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`(`npx web-push generate-vapid-keys`로 생성), 선택 `VAPID_SUBJECT`. 공개 키를 바꾸면 다시 빌드해야 한다.
- **온라인일 때만 최신 반영**: 연결되어 있으면 화면을 볼 때 3분마다, 다시 화면으로 돌아왔을 때, 그리고 연결이 돌아온 순간 새 공고를 받아 반영한다. 끊겨 있으면 서비스 워커가 마지막으로 본 화면을 보여 주고 아래에 오프라인 안내를 띄운다(`experimental.useOffline`).

## 카카오톡 단톡방 공지 봇

새 공모전이 올라오면 단체 채팅방에 자동으로 공지하고, `!마감`·`!새공고`·`!검색 키워드` 같은 명령에 답한다. 휴대폰 대신 클라우드 서버의 가상 안드로이드(Redroid)에서 돌릴 수 있다. 설치 순서는 [docs/kakao-bot.md](docs/kakao-bot.md)를 따른다.

- 봇 스크립트: `bot/unibee-bot.js` (MessengerBot R). 서버가 준 글을 올리기만 한다.
- 가상 안드로이드: `deploy/kakao-bot/` (`compose.yaml`, `setup.sh`, `after-login.sh`)
- 서버 주소: `/api/bot/updates`(새 공고 공지), `/api/bot/command`(명령 답글), `/api/bot/feed`(마감 임박 요약)

## 화면과 기술 구성

- **갤러리**: 포스터 카드, 마감 배지(D-day·접수 예정·마감), NEW 표시, 분야 칩(건수 포함)·대학(원광대·한양대)·관심만·대상·상태·정렬 필터. 정렬은 **새로 올린 순**(기본값, `data/contests.json`에 올린 차례) · 신규 공고순 · 마감 임박순 중에서 고릅니다. `/` 키로 검색창에 바로 들어갑니다.
- **공고 상세**: 네이티브 `<dialog>` 시트(모바일은 아래에서 올라오는 시트). 신청·원문 링크, 공유(Web Share API, 미지원 시 링크 복사), Google 캘린더 추가와 `.ics` 내려받기.
- **주소 상태**: 검색어·필터·보기·열어 둔 공고가 주소(`?q=…&cat=…&wku=1&hyu=1&c=공고id`)에 남아 공유·새로 고침에도 같은 화면이 열립니다. 대학 필터는 학교별 플래그(`wku`=원광대, `hyu`=한양대)를 씁니다.
- **렌더링**: Next.js 16 Cache Components. 정적 셸을 먼저 보내고 공고 목록은 `'use cache'` + `cacheTag("contests")`로 캐시하며, 관리 화면·피클 API·자동 수집이 쓸 때마다 태그를 무효화합니다.
- **UI 기법**: React 19 `<ViewTransition>`(필터·보기 전환 애니메이션), `useSyncExternalStore`로 관심 공고 동기화, CSS 캐스케이드 레이어·중첩·`light-dark()` 다크 모드·컨테이너 쿼리·`:has()`·`@starting-style`·스크롤 기반 애니메이션·`appearance: base-select`(지원 브라우저). 움직임 줄이기·고대비 설정을 따릅니다.
- **검색 노출**: 메타데이터·Open Graph, `manifest.webmanifest`(홈 화면 추가), `robots.txt`, `sitemap.xml`, WebSite 구조화 데이터(사이트 검색).

## 출처와 수집 방식

| 출처 | 자동 수집 범위 |
| --- | --- |
| [대한민국 정책브리핑 진행 중 이벤트](https://www.korea.kr/etc/byulBeforeList.do) | 공개 목록의 공모 관련 제목, 주최기관, 접수 기간, 원문 주소 |
| [국토연구원 공모전](https://www.krihs.re.kr/board.es?bid=0055&mid=a10403010000) | 공개 목록의 제목, 대상, 기간과 상세 공고의 첨부 주소 |

각 출처의 첫 페이지를 읽습니다. 같은 공고는 고정된 식별자로 갱신합니다. 출처 조회 실패 시 그 출처의 기존 공고를 보존합니다. 자동 수집된 마감 공고는 마감일로부터 120일 동안 조회할 수 있습니다. 정책브리핑 목록에서 참가 대상이 확인되지 않은 항목은 전체 목록에 표시하고 대상 필터에서는 제외합니다.

수집 코드는 `lib/sources.ts`에 있습니다. 새 자동 출처를 추가할 때 `lib/contests.ts`의 출처 목록과 `lib/sources.ts`의 수집 함수를 갱신합니다. 위비티와 링커리어는 추가 공고를 찾을 때 참고할 수 있습니다. [위비티](https://www.wevity.com/) · [링커리어](https://linkareer.com/)

## Vercel 배포

1. Vercel에서 Next.js 프로젝트를 만들고 Root Directory를 `contest-radar`로 지정합니다. 이 폴더만 별도 저장소로 올리는 경우 저장소 루트를 사용합니다.
2. 프로젝트에 **Private Vercel Blob** 저장소를 연결합니다. 저장소의 읽기·쓰기 토큰을 Vercel Production 환경 변수 `BLOB_READ_WRITE_TOKEN`에 등록합니다.
3. Production 환경 변수의 `ADMIN_SECRET`에 관리자 비밀번호를 설정합니다. 다른 도메인에 배포하면 `NEXT_PUBLIC_SITE_URL`(예: `https://example.com`)을 등록합니다. `CRON_SECRET`과 `ADMIN_SESSION_SECRET`에는 서로 다른 임의 문자열을 등록합니다. 수신 API를 쓸 경우 `PICKLE_INGEST_TOKEN`에도 별도 값을 등록합니다. 예를 들어 로컬에서 `node -e "console.log(require('node:crypto').randomBytes(24).toString('hex'))"`로 만들 수 있습니다. 로컬에서는 `.env.local`에 기록합니다.
4. 프로덕션 배포 후 **Observability → Schedules → Cron Jobs**에서 `/api/cron/refresh`를 한 번 실행합니다. 실행 로그와 공개 공고 목록을 확인합니다.

`vercel.json`의 `0 23 * * *`는 한국시간 매일 오전 8시를 기준으로 하루 한 번 실행합니다. Hobby에서는 오전 8시 00분~59분 사이에 실행될 수 있습니다. [Vercel Cron 설정](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs) · [Hobby 실행 간격](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) · [Vercel Blob](https://vercel.com/docs/vercel-blob)
