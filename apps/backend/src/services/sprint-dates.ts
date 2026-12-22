export const dayInMilliseconds = 24 * 60 * 60 * 1000;

// * A Sprint of N days covers N calendar days, counting its first and last day, so a 14-day Sprint that starts on a Monday ends on the Sunday after next.
export function endDateFor(startDate: string, sprintLengthDays: number): string {
  const start = new Date(`${startDate}T00:00:00.000Z`);
  return new Date(start.getTime() + (sprintLengthDays - 1) * dayInMilliseconds).toISOString().slice(0, 10);
}

// * Phnom Penh has no daylight saving and is always 7 hours ahead of UTC. The calendar day there decides whether a Sprint's end date has passed and whether a due date is overdue.
export const phnomPenhOffsetMilliseconds = 7 * 60 * 60 * 1000;

export function phnomPenhDay(now: Date): string {
  return new Date(now.getTime() + phnomPenhOffsetMilliseconds).toISOString().slice(0, 10);
}
