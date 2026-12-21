import type { Services } from "./services";
import { phnomPenhOffsetMilliseconds } from "./services/sprint-dates";

type Log = { info(message: string): void; error(message: string): void };

const hourInMilliseconds = 60 * 60 * 1000;
const dayInMilliseconds = 24 * hourInMilliseconds;

// * The job runs at 07:00 in Phnom Penh, which is 00:00 UTC. A fixed offset avoids needing time zone data in the container.
const runTimeUtc = (7 * hourInMilliseconds - phnomPenhOffsetMilliseconds + dayInMilliseconds) % dayInMilliseconds;

export function millisecondsUntilNextRun(now: Date): number {
  const sinceRunTime = (now.getTime() - runTimeUtc) % dayInMilliseconds;
  return dayInMilliseconds - sinceRunTime;
}

// ? A refused connection arrives as an AggregateError with an empty message, so the code (ECONNREFUSED) is the useful part.
function reasonOf(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const code = (error as { code?: unknown }).code;
  return error.message || (typeof code === "string" ? code : error.name);
}

// * A failure is logged and never thrown, so the schedule keeps going and tries again the next day. The reminders carry a once key per day, so a retry never duplicates.
export async function runDailyJob(rules: Pick<Services, "sendDailyReminders">, now: Date, log: Log): Promise<boolean> {
  try {
    const { day, reminders } = await rules.sendDailyReminders(now);
    log.info(`Daily reminders for ${day}: ${reminders} checked`);
    return true;
  } catch (error) {
    log.error(`DAILY REMINDERS FAILED: ${reasonOf(error)}`);
    return false;
  }
}

export function scheduleDailyJob(rules: Pick<Services, "sendDailyReminders">, log: Log): void {
  const scheduleNext = () => {
    setTimeout(() => {
      void runDailyJob(rules, new Date(), log).finally(scheduleNext);
    }, millisecondsUntilNextRun(new Date()));
  };
  // * Run once at start-up too, so a start after 07:00 still sends that day's reminders. The once keys make it harmless on a day that already ran.
  void runDailyJob(rules, new Date(), log);
  scheduleNext();
  log.info("Daily reminders run every day at 07:00 Phnom Penh time (00:00 UTC)");
}
