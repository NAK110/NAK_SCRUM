export const phnomPenhTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Phnom_Penh",
});

export const phnomPenhClock = new Intl.DateTimeFormat("en-GB", { timeStyle: "short", timeZone: "Asia/Phnom_Penh" });

export const phnomPenhDate = (instant: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Phnom_Penh" }).format(instant);

export const phnomPenhToday = () => phnomPenhDate(new Date());

const day = (date: string) => Date.parse(`${date}T00:00:00Z`);

export const daysBetween = (from: string, to: string) => Math.round((day(to) - day(from)) / 86_400_000);

// * The year shows only when it is not the current one, as in "23 Dec" and "5 Jan 2027".
export function shortDate(date: string) {
  const year = date.slice(0, 4) === phnomPenhToday().slice(0, 4) ? undefined : "numeric";
  return new Date(day(date)).toLocaleDateString("en-GB", { day: "numeric", month: "short", year, timeZone: "UTC" });
}

export const isDueSoon = (dueDate: string) => [0, 1].includes(daysBetween(phnomPenhToday(), dueDate));

export const dateRange = (from: string, to: string) => `${shortDate(from)} to ${shortDate(to)}`;
