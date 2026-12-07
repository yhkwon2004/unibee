# 유니비

대학생, 대학원생, 일반인이 참여할 수 있는 공모전과 경연대회 웹앱입니다. 갤러리에서 공고 포스터, 모집 요약, 참가 대상, 마감일을 확인합니다. 카드의 하트로 관심 공고를 표시하면 브라우저(localStorage)에 저장되고, 마감 캘린더에는 좋아요한 공고만 한국시간 접수 마감일로 표시되며 날짜를 선택하면 상세와 포스터가 나옵니다. 두 화면에서 검색과 필터, 정렬을 사용할 수 있습니다. 분야는 체크박스로 여러 개를 함께 고를 수 있고(고른 것이 없으면 전체 분야), 바로 옆의 **원광대** 체크박스를 켜면 원광대학교가 주최·주관한 공고만 남습니다(분야 선택과 AND). 원광대 공고 카드에는 학교 색 배지(`원광대`)가 붙습니다.

## 로컬 개발

Node.js 22에서 프로젝트 폴더를 열고 실행합니다.

```powershell
npm ci
npm run refresh
npm run dev
```

[로컬 웹앱](http://localhost:3000)을 엽니다. 초기 등록 공고는 `data/contests.json`에서 읽습니다. 수집 명령은 공개 출처를 조회해 `data/.snapshot.json`을 갱신합니다. 자동 수집 파일은 Git에서 제외됩니다.

`npm test`는 정렬, 한국시간 마감 처리, 출처 파싱과 갱신을 검사합니다. `npm run typecheck`는 타입을 검사하고 `npm run build`는 배포용 빌드를 만듭니다.

## 공고와 링크 추가

`data/contests.json`에 고유한 `id`, 제목, 주최기관, 분야, 참가 대상, 마감일과 원문 주소를 입력합니다. 날짜는 `2026-12-18`, 시간이 있으면 `2026-12-18T18:00:00` 형식의 한국시간을 입력합니다. 공고일이 확인되면 `publishedOn`을 채웁니다.

| 필드 | 화면에 표시되는 정보 |
| --- | --- |
| `url` | 주최기관 공고 원문 |
| `applyUrl` | 공식 신청 페이지 |
| `attachments` | 공고문, 신청서 등 `label`과 `url`로 연결한 자료 |
| `audiences`, `eligibility` | 대상 필터에 쓸 분류와 실제 참가 조건 |

자료는 원본 주소로 연결합니다. 기관이 파일을 신청 페이지 내부에서만 제공하는 경우 원문 링크에서 확인할 수 있습니다.

공고 관리의 **관련 자료 추가**에서 자료 URL이나 최대 3MB 파일을 등록할 수 있습니다. PDF, 한글, 오피스 문서, JPG·PNG, ZIP을 지원합니다. 등록된 파일은 선택한 공고의 상세에서 공개 다운로드할 수 있습니다.

## 피클 AI에서 운영 사이트에 공고 올리기

1. 아래 요청문을 피클에 보내고 웹 작업을 승인합니다. [피클에서 웹 작업 맡기기](https://www.pickle.com/help/tasks/delegate)
2. 로그인이 필요하면 피클의 브라우저를 넘겨받아 [운영 공고 관리](https://contest-radar-tau.vercel.app/manage)에 관리자 비밀번호를 입력한 뒤 작업을 넘겨줍니다. [피클 브라우저 넘겨받기](https://www.pickle.com/help/tasks/take-over-browser)
3. 피클이 **피클 JSON 등록**에서 파일을 불러오거나 JSON을 붙여넣고 **공고 반영**을 누릅니다. 등록 건수와 [공개 갤러리](https://contest-radar-tau.vercel.app/)에 표시된 제목을 확인합니다.
4. 기존 공고를 바꿀 때에는 **공고 보완**에서 제목을 선택하고 필요한 항목만 저장합니다. 텍스트나 URL만 수정하는 경우에는 파일을 선택할 필요가 없습니다.

피클에 보낼 요청문

```text
대학생·대학원생·일반인이 참여할 수 있는 국내 공모전과 경연대회의 공개 공고를 찾아줘.
주최기관 원문에서 접수 마감일과 참가 조건을 확인해. 공고마다 원문 URL 하나를 사용하고,
공고명이나 접수 마감일을 확인할 수 없으면 목록에서 제외해.
아래 형식의 JSON 객체로 준비해. 날짜는 YYYY-MM-DD, 시간이 확인되면 한국시간 YYYY-MM-DDTHH:mm:ss로 적어줘.
확인되지 않은 선택 항목은 빼고, posterUrl은 공식 포스터를 바로 여는 HTTPS 이미지 주소일 때만 넣어줘.
audiences는 "대학생", "대학원생", "일반인" 중 조건에 맞는 값만 배열로 넣어줘.
https://contest-radar-tau.vercel.app/manage 에서 피클 JSON 등록에 JSON을 붙여넣고 공고 반영을 눌러줘.
로그인 화면이 나오면 브라우저를 나에게 넘겨줘. 성공 메시지와 공개 갤러리에서 제목을 확인한 뒤 결과를 알려줘.

{"contests":[{"title":"공고명","organizer":"주최기관","url":"공고 원문 URL","endsAt":"마감일","startsAt":"시작일","publishedOn":"게시일","audiences":["대학생"],"eligibility":"참가 자격","summary":"공고 요약","applyUrl":"신청 URL","posterUrl":"포스터 이미지 URL","attachments":[{"label":"신청서","url":"자료 URL"}]}]}
```

피클의 예약 작업으로 같은 요청을 매일 받아볼 수도 있습니다. [피클 예약 작업 도움말](https://pickle.com/help/tasks/scheduled?lang=kr)

자동화 또는 별도 스크립트에서는 같은 JSON을 `POST /api/pickle/import`에 보냅니다. `Content-Type: application/json`과 `Authorization: Bearer <PICKLE_INGEST_TOKEN>` 헤더를 사용합니다. 제목(`title`), 주최기관(`organizer`), 원문(`url`), 접수 마감(`endsAt`)이 필수입니다. 요청당 최대 30건, 64KB이며 같은 원문은 갱신됩니다.

새 공고는 저장 후 목록에 공개됩니다. 포스터 주소가 있는 공고는 목록에 썸네일을 표시하며 상세에서 크게 볼 수 있습니다. 이미지 출처가 직접 표시를 제한하면 원본 링크를 제공합니다.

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
3. Production 환경 변수의 `ADMIN_SECRET`에 관리자 비밀번호를 설정합니다. `CRON_SECRET`과 `ADMIN_SESSION_SECRET`에는 서로 다른 임의 문자열을 등록합니다. 수신 API를 쓸 경우 `PICKLE_INGEST_TOKEN`에도 별도 값을 등록합니다. 예를 들어 로컬에서 `node -e "console.log(require('node:crypto').randomBytes(24).toString('hex'))"`로 만들 수 있습니다. 로컬에서는 `.env.local`에 기록합니다.
4. 프로덕션 배포 후 **Observability → Schedules → Cron Jobs**에서 `/api/cron/refresh`를 한 번 실행합니다. 실행 로그와 공개 공고 목록을 확인합니다.

`vercel.json`의 `0 23 * * *`는 한국시간 매일 오전 8시를 기준으로 하루 한 번 실행합니다. Hobby에서는 오전 8시 00분~59분 사이에 실행될 수 있습니다. [Vercel Cron 설정](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs) · [Hobby 실행 간격](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) · [Vercel Blob](https://vercel.com/docs/vercel-blob)
