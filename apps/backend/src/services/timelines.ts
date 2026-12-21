import type { Repositories, TimelineRecord, Tx, WorkItemRow } from "../repositories";

type Span = { startDate: string; endDate: string };

// * Both ends are YYYY-MM-DD text, so comparing the strings compares the dates.
export const fitsWithin = (timeline: TimelineRecord, outer: Span) =>
  outer.startDate <= timeline.startDate && timeline.dueDate <= outer.endDate;

export const asSpan = (timeline: TimelineRecord): Span => ({ startDate: timeline.startDate, endDate: timeline.dueDate });

// * An item that leaves a Sprint no longer has dates inside it, so its Timeline and its Tasks' Timelines are cleared and each clearing is recorded.
export async function clearTimelines(
  workItems: Repositories["workItems"],
  tx: Tx,
  row: Pick<WorkItemRow, "id" | "timeline" | "tasks">,
  actorId: number,
  now: Date,
  sprintId?: number,
): Promise<void> {
  const holders = [row, ...row.tasks].filter((item) => item.timeline !== null);
  for (const item of holders) {
    await workItems.saveTimeline(tx, item.id, null);
  }
  await workItems.addHistory(
    tx,
    holders.map((item) => ({
      workItemId: item.id,
      actorId,
      kind: "timeline_changed" as const,
      oldValue: item.timeline,
      newValue: null,
      occurredAt: now,
      sprintId,
    })),
  );
}
