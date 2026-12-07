const monthFormat = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", timeZone: "UTC" });
const dayFormat = new Intl.DateTimeFormat("ko-KR", {
  year: "numeric", month: "long", day: "numeric", weekday: "long", timeZone: "UTC",
});

const readDay = (day: string) => new Date(day + "T00:00:00Z");
const writeDay = (day: Date) => day.toISOString().slice(0, 10);

export const monthLabel = (day: string) => monthFormat.format(readDay(day));
export const fullDayLabel = (day: string) => dayFormat.format(readDay(day));

export function shiftDay(day: string, amount: number) {
  const date = readDay(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return writeDay(date);
}

export function shiftMonth(day: string, amount: number) {
  const date = readDay(day);
  const previousDay = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + amount + 1, 0);
  date.setUTCDate(Math.min(previousDay, date.getUTCDate()));
  return writeDay(date);
}

export function monthWeeks(day: string) {
  const first = day.slice(0, 7) + "-01";
  const last = shiftDay(shiftMonth(first, 1), -1);
  const start = shiftDay(first, -readDay(first).getUTCDay());
  const end = shiftDay(last, 6 - readDay(last).getUTCDay());
  const weeks: string[][] = [];

  for (let week = start; week <= end; week = shiftDay(week, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, position) => shiftDay(week, position)));
  }
  return weeks;
}
