import { siteName, siteUrl } from "./site";
import type { Contest } from "./contests";

type Deadline = Pick<Contest, "id" | "title" | "organizer" | "endsAt" | "url"> & { applyUrl?: string };

const compact = (day: string) => day.slice(0, 10).replaceAll("-", "");

function nextDay(day: string) {
  const date = new Date(day.slice(0, 10) + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/** iCalendar TEXT 값 이스케이프(RFC 5545 3.3.11). */
function text(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** 75옥텟 줄 접기(RFC 5545 3.1). 한글이 잘리지 않게 코드 포인트 단위로 자른다. */
function fold(line: string) {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  for (const character of line) {
    if (encoder.encode(current + character).byteLength > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = character;
    } else {
      current += character;
    }
  }
  parts.push(current);
  return parts.join("\r\n ");
}

/**
 * 마감일을 하루 종일 일정으로 담은 .ics 본문. 시간이 있는 마감은 설명에 시각을 적는다.
 * stamp는 테스트에서 고정할 수 있게 받는다.
 */
export function deadlineIcs(item: Deadline, stamp = new Date()) {
  const time = item.endsAt.length > 10 ? ` ${item.endsAt.slice(11, 16)}(한국시간)` : "";
  const link = item.applyUrl ?? item.url;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${siteName}//Contest Deadlines//KO`,
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${item.id}@${new URL(siteUrl).host}`,
    `DTSTAMP:${stamp.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
    `DTSTART;VALUE=DATE:${compact(item.endsAt)}`,
    `DTEND;VALUE=DATE:${compact(nextDay(item.endsAt))}`,
    `SUMMARY:${text(`[마감] ${item.title}`)}`,
    `DESCRIPTION:${text(`${item.organizer} · 접수 마감 ${item.endsAt.slice(0, 10)}${time}\n${link}`)}`,
    `URL:${link}`,
    "BEGIN:VALARM",
    "TRIGGER:-P1D",
    "ACTION:DISPLAY",
    `DESCRIPTION:${text(`내일 마감: ${item.title}`)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Google 캘린더 일정 추가 화면 주소. */
export function googleCalendarUrl(item: Deadline) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `[마감] ${item.title}`,
    dates: `${compact(item.endsAt)}/${compact(nextDay(item.endsAt))}`,
    details: `${item.organizer}\n${item.applyUrl ?? item.url}`,
    ctz: "Asia/Seoul",
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}
