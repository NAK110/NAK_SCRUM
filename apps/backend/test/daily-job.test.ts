import { describe, expect, it, vi } from "vitest";
import { millisecondsUntilNextRun, runDailyJob } from "../src/daily-job";

const hour = 60 * 60 * 1000;

describe("when the next run starts", () => {
  it("is 07:00 in Phnom Penh, which is 00:00 UTC", () => {
    expect(millisecondsUntilNextRun(new Date("2026-03-04T23:00:00.000Z"))).toBe(1 * hour);
    expect(millisecondsUntilNextRun(new Date("2026-03-04T00:30:00.000Z"))).toBe(23.5 * hour);
  });

  it("waits a whole day when the run time has just passed or is now", () => {
    expect(millisecondsUntilNextRun(new Date("2026-03-04T00:00:00.000Z"))).toBe(24 * hour);
    expect(millisecondsUntilNextRun(new Date("2026-03-04T00:00:00.001Z"))).toBe(24 * hour - 1);
  });
});

describe("a run of the daily job", () => {
  it("logs the day and how many reminders it checked", async () => {
    const log = { info: vi.fn(), error: vi.fn() };
    const rules = { sendDailyReminders: vi.fn().mockResolvedValue({ day: "2026-03-05", reminders: 3 }) };

    await runDailyJob(rules, new Date("2026-03-05T00:00:00.000Z"), log);

    expect(rules.sendDailyReminders).toHaveBeenCalledWith(new Date("2026-03-05T00:00:00.000Z"));
    expect(log.info).toHaveBeenCalledWith("Daily reminders for 2026-03-05: 3 checked");
    expect(log.error).not.toHaveBeenCalled();
  });

  it("logs a failed run with the reason and does not throw, so the next day runs", async () => {
    const log = { info: vi.fn(), error: vi.fn() };
    const rules = { sendDailyReminders: vi.fn().mockRejectedValue(new Error("connection refused")) };

    await expect(runDailyJob(rules, new Date("2026-03-05T00:00:00.000Z"), log)).resolves.toBe(false);

    expect(log.error).toHaveBeenCalledWith("DAILY REMINDERS FAILED: connection refused");
  });

  it("names the error code when the error has no message", async () => {
    const log = { info: vi.fn(), error: vi.fn() };
    const refused = Object.assign(new Error(""), { code: "ECONNREFUSED" });
    const rules = { sendDailyReminders: vi.fn().mockRejectedValue(refused) };

    await runDailyJob(rules, new Date("2026-03-05T00:00:00.000Z"), log);

    expect(log.error).toHaveBeenCalledWith("DAILY REMINDERS FAILED: ECONNREFUSED");
  });
});
