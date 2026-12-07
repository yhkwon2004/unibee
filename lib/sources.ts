import { createHash } from "node:crypto";
import { load } from "cheerio";
import { audiences, contestSchema, daysUntil, posterLink, type Audience, type Contest, type SourceId } from "./contests";

export const listings = {
  korea: { name: "대한민국 정책브리핑", url: "https://www.korea.kr/etc/byulBeforeList.do" },
  krihs: { name: "국토연구원", url: "https://www.krihs.re.kr/board.es?bid=0055&mid=a10403010000" },
};

const clean = (text: string) => text.replace(/\s+/g, " ").trim();

async function html(url: string) {
  const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return load(await response.text());
}

function dateRange(text: string) {
  return clean(text).match(/\d{4}[.-]\d{2}[.-]\d{2}/g)?.map((date) => date.replaceAll(".", "-")) ?? [];
}

function posterFrom(src: string | undefined, base: string) {
  if (!src || !URL.canParse(src, base)) return undefined;
  const parsed = posterLink.safeParse(new URL(src, base).href);
  return parsed.success ? parsed.data : undefined;
}

function categoryFor(text: string): Contest["category"] {
  if (/논문|학술/.test(text)) return "학술·논문";
  if (/영상|사진|디자인|포스터/.test(text)) return "영상·디자인";
  if (/데이터|해커톤|기술|AI/.test(text)) return "데이터·IT";
  if (/아이디어|기획|제안/.test(text)) return "기획·아이디어";
  if (/글짓기|역사|문학|법률/.test(text)) return "인문·사회";
  return "기타";
}

function audienceFor(eligibility: string): Audience[] {
  if (/누구나|제한\s*없음/.test(eligibility)) return [...audiences];
  const result: Audience[] = [];
  if (/대학생|학부생|대학\s*\(원\)\s*생|대학\s*(?:및|·)\s*대학원/.test(eligibility)) result.push("대학생");
  if (/대학원생|대학\s*\(원\)\s*생|대학\s*(?:및|·)\s*대학원/.test(eligibility)) result.push("대학원생");
  if (/일반인|일반 국민/.test(eligibility)) result.push("일반인");
  return result;
}

export function parseKorea($: ReturnType<typeof load>) {
  const listing = $(".list_type.event > ul");
  const rows = listing.find("a:has(.text .source)");
  if (!listing.length || (!rows.length && listing.find("a").length)) {
    throw new Error("공개 이벤트 목록을 찾지 못했습니다.");
  }
  const records: Contest[] = [];
  for (const row of rows.toArray()) {
    const link = $(row);
    const heading = clean(link.find(".text > strong").text()).match(/^\[([^\]]+)\]\s*(.+)$/);
    const href = link.attr("href");
    const [startsAt, endsAt] = dateRange(link.find(".source").text());
    if (!heading || !href || !startsAt || !endsAt) continue;
    const [, organizer, title] = heading;
    if (!/공모|경진대회|해커톤|챌린지|콘테스트/.test(title) ||
      /지방정부 우수모델|청소년 정책 패널|수상작 발표|공개검증/.test(title)) continue;
    const url = new URL(href, listings.korea.url);
    if (!["http:", "https:"].includes(url.protocol)) continue;
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.*|pageIndex|pageItm|searchGbn|searchOrderSort)$/i.test(key)) url.searchParams.delete(key);
    }
    url.hash = "";
    url.searchParams.sort();
    const hash = createHash("sha256").update(url.href).digest("hex").slice(0, 16);
    records.push(contestSchema.parse({
      id: `korea-${hash}`, title, organizer, category: categoryFor(title),
      audiences: [], startsAt, endsAt, url: url.href, source: "korea",
      posterUrl: posterFrom(link.find(".thumb img").attr("src"), listings.korea.url),
    }));
  }
  return records;
}

export function parseKrihsList($: ReturnType<typeof load>) {
  const rows = $(".competition .c_list > li .c_txt");
  if (!rows.length && !$(".competition .c_list").length) throw new Error("공모전 목록을 찾지 못했습니다.");
  const records: Contest[] = [];
  for (const row of rows.toArray()) {
    const item = $(row);
    const id = item.find("a[href*='list_no=']").first().attr("href")?.match(/[?&]list_no=(\d+)/)?.[1];
    const fields = Object.fromEntries(item.find("li:has(strong + span)").toArray().map((field) => [
      clean($(field).children("strong").text()), clean($(field).children("span").text()),
    ]));
    const title = clean(item.find(".tit").first().text());
    const [startsAt, endsAt] = dateRange(fields["응모기간"] ?? "");
    const eligibility = fields["응모대상"] ?? "";
    const groups = audienceFor(eligibility);
    if (!id || !title || !startsAt || !endsAt || !groups.length) continue;
    const url = new URL(listings.krihs.url);
    url.searchParams.set("act", "view");
    url.searchParams.set("list_no", id);
    records.push(contestSchema.parse({
      id: `krihs-${id}`, title, organizer: fields["주최"] || listings.krihs.name,
      category: categoryFor(fields["공모전분야"] || title), audiences: groups,
      eligibility, startsAt, endsAt, url: url.href, source: "krihs",
      posterUrl: posterFrom(item.siblings(".c_img").find("img").attr("src"), listings.krihs.url),
    }));
  }
  return records;
}

function addKrihsDetails(item: Contest, $: ReturnType<typeof load>) {
  if (!$(".board_view").length) throw new Error("공모전 상세를 찾지 못했습니다.");
  const attachments = $(".board_view .file li:has(a[href^='/boardDownload.es'])").toArray().map((entry) => {
    const row = $(entry);
    const href = row.find("a[href^='/boardDownload.es']").first().attr("href")!;
    const label = clean(row.clone().children().remove().end().text()) || "공고 첨부파일";
    return { label, url: new URL(href, item.url).href };
  });
  const timePatterns = item.endsAt.split("-").map(Number).join("\\s*[.-]\\s*0?");
  const closeLine = clean($(".board_view .contents").text()).match(
    new RegExp(`${timePatterns}\\s*\\.?\\s*(?:\\([가-힣]\\))?\\s*(\\d{1,2})(?::(\\d{2})(?::(\\d{2}))?|시)`),
  );
  const endsAt = closeLine
    ? `${item.endsAt}T${closeLine[1].padStart(2, "0")}:${closeLine[2] ?? "00"}:${closeLine[3] ?? "00"}`
    : item.endsAt;
  const dated = contestSchema.safeParse({ ...item, endsAt, attachments });
  return dated.success ? dated.data : contestSchema.parse({ ...item, attachments });
}

// shortcut: 공개 목록 첫 페이지만 수집합니다. 대상 출처가 늘어나면 출처별 페이지 이동을 추가합니다.
export async function fetchSource(id: SourceId, now: Date): Promise<Contest[]> {
  const page = await html(listings[id].url);
  if (id === "korea") return parseKorea(page);
  const recent = parseKrihsList(page).filter((item) => daysUntil(item.endsAt, now) >= -120);
  return Promise.all(recent.map(async (item) => addKrihsDetails(item, await html(item.url))));
}
