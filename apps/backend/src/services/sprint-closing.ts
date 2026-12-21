import type { Sprint, SprintDestinationChoice } from "@nak/shared";
import type { Repositories, SprintPastEnd } from "../repositories";
import { placeInBacklog } from "./backlog-ranking";
import { moveOnFromReview, removeBlockedMark } from "./leaving-sprint";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { phnomPenhDay } from "./sprint-dates";
import { toSprint } from "./sprints";
import { clearTimelines } from "./timelines";
import { keyOf, roleIn } from "./work-item-views";

export type SprintClosingServices = {
  closeSprint(actor: Actor, sprintId: number, destinations: SprintDestinationChoice[], now: Date): Promise<Result<Sprint>>;
  // * Active Sprints whose end date is before today in Phnom Penh. The daily job that sends the reminder (story 69) reads this.
  listSprintsPastEnd(now: Date): Promise<SprintPastEnd[]>;
};

export function createSprintClosingServices(repositories: Repositories): SprintClosingServices {
  const { projects, sprints, workItems, connection, transaction } = repositories;

  return {
    closeSprint: (actor, sprintId, destinations, now) =>
      transaction(async (tx) => {
        const found = await sprints.findRecordById(tx, sprintId);
        if (!found) return refuse("NotFound");
        const project = await projects.findRowById(tx, found.projectId);
        const role = project ? roleIn(project, actor) : undefined;
        if (!project || !role) return refuse("NotProjectMember");
        if (role !== "scrum_master") return refuse("NotScrumMaster");

        // ! The Project lock is taken before the state is read, so a close waits for any change to the Sprint's items and acts on what they are now.
        await workItems.lockProject(tx, project.id);
        const sprint = await sprints.findRecordById(tx, sprintId);
        if (!sprint) return refuse("NotFound");
        if (sprint.state === "closed") return refuse("SprintClosed");
        if (sprint.state !== "active") return refuse("SprintNotActive");

        const row = await sprints.findRowById(tx, sprintId);
        if (!row) return refuse("NotFound");

        const chosen = new Map(destinations.map((choice) => [choice.key, choice.sprintId]));
        const inSprint = new Map(row.workItems.map((item) => [keyOf(item), item]));
        for (const key of chosen.keys()) {
          const item = inSprint.get(key);
          if (!item) return refuse("ItemNotInSprint");
          if (item.status === "done") return refuse("ItemDone");
        }

        const unfinished = row.workItems.filter((item) => item.status !== "done");
        const unplaced = unfinished.filter((item) => !chosen.has(keyOf(item)));
        if (unplaced.length > 0) {
          return refuse("DestinationsMissing", { unplaced: unplaced.map((item) => ({ key: keyOf(item), title: item.title })) });
        }

        for (const destinationId of new Set(chosen.values())) {
          if (destinationId === null) continue;
          const planned = await sprints.findRecordById(tx, destinationId);
          if (planned?.projectId !== project.id || planned.state !== "planned") return refuse("DestinationNotPlanned");
        }

        const leaving = { id: sprint.id, name: sprint.name };
        const toBacklog: number[] = [];
        for (const item of unfinished) {
          const full = await workItems.findById(tx, item.id);
          if (!full) return refuse("NotFound");
          const destinationId = chosen.get(keyOf(item))!;

          await clearTimelines(workItems, tx, full, actor.id, now);
          await moveOnFromReview(repositories, tx, full, leaving, actor.id, now);
          await removeBlockedMark(repositories, tx, full, leaving, actor.id, now);
          await workItems.saveSprint(tx, item.id, destinationId);
          if (destinationId === null) toBacklog.push(item.id);
          const destination = destinationId === null ? null : await sprints.findRecordById(tx, destinationId);
          await workItems.addHistory(tx, [
            {
              workItemId: item.id,
              actorId: actor.id,
              kind: "carried_over",
              oldValue: { sprint: leaving },
              newValue: { sprint: destination && { id: destination.id, name: destination.name } },
              occurredAt: now,
              sprintId: sprint.id,
            },
          ]);
        }
        // * Each item is placed at the top in turn, so the last one placed ends on top. Going through them in reverse keeps the Sprint's order.
        for (const id of toBacklog.reverse()) await placeInBacklog(workItems, tx, project.id, id, null);

        await sprints.saveResults(
          tx,
          row.workItems.map((item) => {
            const destinationId = item.status === "done" ? undefined : chosen.get(keyOf(item));
            return {
              sprintId,
              workItemId: item.id,
              statusAtClose: item.status,
              storyPoints: item.storyPoints,
              assigneeId: item.assignee?.id ?? null,
              destination: destinationId === undefined ? "none" : destinationId === null ? "backlog" : "sprint",
              destinationSprintId: destinationId ?? null,
            };
          }),
        );
        await sprints.close(tx, sprintId, now);

        const closed = await sprints.findRowById(tx, sprintId);
        return closed ? ok(toSprint(closed)) : refuse("NotFound");
      }),

    listSprintsPastEnd: (now) => sprints.listActivePastEnd(connection, phnomPenhDay(now)),
  };
}
