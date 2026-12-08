/** 운영 사이트 주소. 다른 도메인에 배포하면 NEXT_PUBLIC_SITE_URL로 바꾼다(끝의 / 없이). */
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://contest-radar-tau.vercel.app").replace(/\/+$/, "");
export const siteName = "유니비";
export const siteDescription = "대학생, 대학원생과 일반인이 참여할 수 있는 공모전과 경연대회를 한곳에서 찾아보세요.";

/** 공고 데이터 캐시 태그. 공고가 바뀌는 모든 쓰기 경로에서 이 태그를 무효화한다. */
export const contestsTag = "contests";

/**
 * 같은 사이트에 올려 둔 포스터(https://…/posters/x.jpg)는 상대 경로로 바꿔
 * 로컬·미리보기 배포에서도 같은 서버의 정적 파일을 바로 읽게 한다.
 */
export function localPoster(url: string | undefined) {
  if (!url) return url;
  const prefix = siteUrl + "/posters/";
  return url.startsWith(prefix) ? url.slice(siteUrl.length) : url;
}
