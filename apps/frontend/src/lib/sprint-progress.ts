import type { BoardCard } from "@nak/shared";
import { daysBetween, phnomPenhToday } from "@/lib/phnom-penh-time";

// * Counts today, so the last day of the Sprint shows 1 day left. Zero or less means the Sprint has ended.
export const daysLeft = (endDate: string) => daysBetween(phnomPenhToday(), endDate) + 1;

export const daysLeftText = (left: number) => (left === 1 ? "1 day left" : `${left} days left`);

// * A Task carries no Story Points of its own, so only Stories and Bugs count. Points are accepted when the item is Done.
export function pointsProgress(items: Pick<BoardCard, "type" | "status" | "storyPoints">[]) {
  const estimated = items.filter((item) => item.type !== "task");
  const sum = (list: typeof items) => list.reduce((points, item) => points + (item.storyPoints ?? 0), 0);
  return { total: sum(estimated), accepted: sum(estimated.filter((item) => item.status === "done")) };
}
