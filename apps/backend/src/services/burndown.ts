import type { Burndown } from "@nak/shared";
import type { BurndownItemRow, Repositories } from "../repositories";
import { createAdministratorAccess } from "./access";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { phnomPenhDay } from "./sprint-dates";
import { roleIn } from "./work-item-views";

export type BurndownServices = {
  showBurndown(actor: Actor, sprintId: number, now: Date): Promise<Result<Burndown>>;
};

const dayInMilliseconds = 24 * 60 * 60 * 1000;
const dayNumber = (day: string) => Date.parse(day) / dayInMilliseconds;

function daysFrom(first: string, last: string): string[] {
  return Array.from({ length: dayNumber(last) - dayNumber(first) + 1 }, (_, index) =>
    new Date((dayNumber(first) + index) * dayInMilliseconds).toISOString().slice(0, 10),
  );
}

type Event = BurndownItemRow["events"][number];

const isAcceptance = (event: Event) => event.kind === "status_changed" && (event.newValue as { status: string }).status === "done";

const isScopeChange = (event: Event) => event.kind === "scope_added" || event.kind === "scope_removed";

// * Planning before the start writes no History Event, so who was in the Sprint at a given time is read from the Scope Change before it, or else from the one after it.
function wasInSprint(item: BurndownItemRow, happened: (event: Event) => boolean): boolean {
  const changes = item.events.filter(isScopeChange);
  const before = changes.findLast(happened);
  if (before) return before.kind === "scope_added";
  return changes[0] ? changes[0].kind === "scope_removed" : item.inSprintAtTheEnd;
}

// * The Story Points at a past time are what the first later change replaced.
function pointsOf(item: BurndownItemRow, happened: (event: Event) => boolean): number {
  const later = item.events.find((event) => event.kind === "story_points_changed" && !happened(event));
  return (later ? (later.oldValue as number | null) : item.storyPoints) ?? 0;
}

// * Closing a Sprint writes no Scope Change and no acceptance, so it leaves unfinished items counted.
const remainingAfter = (items: BurndownItemRow[], happened: (event: Event) => boolean) =>
  items.reduce((total, item) => {
    const counted = wasInSprint(item, happened) && !item.events.some((event) => isAcceptance(event) && happened(event));
    return counted ? total + pointsOf(item, happened) : total;
  }, 0);

export function createBurndownServices(repositories: Repositories): BurndownServices {
  const { projects, burndown, transaction } = repositories;
  const { isAdministrator } = createAdministratorAccess(repositories);

  return {
    showBurndown: (actor, sprintId, now) =>
      transaction(async (tx) => {
        const sprint = await burndown.findSprint(tx, sprintId);
        if (!sprint) return refuse("NotFound");
        const project = await projects.findRowById(tx, sprint.projectId);
        if (!roleIn(project, actor) && !(await isAdministrator(tx, actor))) return refuse("NotProjectMember");

        const { state, startDate, endDate, startedAt, closedAt } = sprint;
        if (!startedAt) return refuse("SprintNotStarted");

        const items = await burndown.listItems(tx, sprintId, state);
        const startedDay = phnomPenhDay(startedAt);
        const drawnUntil = phnomPenhDay(closedAt ?? now);
        const startingPoints = remainingAfter(items, (event) => event.occurredAt <= startedAt);
        const idealOn = (date: string) => {
          if (date < startDate || date > endDate) return null;
          const length = dayNumber(endDate) - dayNumber(startDate);
          const left = length === 0 ? 0 : (dayNumber(endDate) - dayNumber(date)) / length;
          return Math.round(startingPoints * left * 10) / 10;
        };

        // * The days widen past the Sprint's dates when it was started early, or closed or still running after its end date.
        const first = startedDay < startDate ? startedDay : startDate;
        const last = drawnUntil > endDate ? drawnUntil : endDate;
        return ok({
          days: daysFrom(first, last).map((date) => ({
            date,
            remaining:
              date >= startedDay && date <= drawnUntil ? remainingAfter(items, (event) => phnomPenhDay(event.occurredAt) <= date && (!closedAt || event.occurredAt <= closedAt)) : null,
            ideal: idealOn(date),
          })),
        });
      }),
  };
}
