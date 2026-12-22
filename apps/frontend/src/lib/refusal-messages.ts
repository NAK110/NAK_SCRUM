import { RefusalError } from "@/lib/api";
import { RefusalNameSchema, type AssignmentPiece, type MissingPiece, type RefusalDetails, type RefusalName } from "@nak/shared";

const messages: Record<RefusalName, string> = {
  NotInvited: "This Google account has not been invited. Ask an Administrator to invite you.",
  PersonDeactivated: "This account has been deactivated. Ask an Administrator for help.",
  EmailNotVerified: "Google has not verified this email address. Verify it with Google, then try again.",
  NotSignedIn: "You are not signed in.",
  NotAdministrator: "Only an Administrator can do this.",
  NotFound: "That person, invitation, Project, or Work Item does not exist. Check it and reload the page.",
  PersonAlreadyExists: "That person already has access or a pending invitation.",
  InvitationNotPending: "That invitation was already used or cancelled.",
  ProjectKeyTaken: "Another Project already uses that key.",
  NotProjectMember: "You are not a member of this Project.",
  NotScrumMaster: "Only this Project's Scrum Master can do this.",
  PersonAlreadyMember: "That person is already in this Project.",
  PersonHoldsAnotherRole: "That person is already the Product Owner or Scrum Master of this Project.",
  NotTeamMember: "Only Team Members can be removed. Replace the Product Owner or Scrum Master instead.",
  NotProductOwnerOrScrumMaster:
    "Only this Project's Product Owner or Scrum Master can write Epics and Stories or set a Bug's Priority.",
  NotBugReporterProductOwnerOrScrumMaster:
    "Only the person who reported this Bug, the Product Owner, or the Scrum Master can edit it.",
  InvalidComment: "A comment needs some text, and at most 5000 characters.",
  NotCommentAuthor: "Only the author can edit a comment.",
  MentionNotProjectMember: "You can only mention active members of this Project.",
  OutdatedVersion: "Someone else changed this item first. The form now shows their version. Make your change again.",
  NotScrumMasterOrTeamMember: "Only this Project's Scrum Master or a Team Member can write Tasks.",
  OnlyStoriesHaveTasks: "Only a Story can have Tasks.",
  StoryNotOpenForTasks: "This Story is In Review or Done, so it can't get new Tasks.",
  NotProductOwner: "Only this Project's Product Owner can rank the Backlog.",
  OnlyStoriesAndBugsHaveStoryPoints: "Only a Story or a Bug can have Story Points.",
  ItemArchived: "This item is archived, so it can't be changed.",
  EpicHasStories: "This Epic still has Stories that are not archived. Archive or move them first.",
  ItemNotReady: "This item is not Ready, so it can't enter a Sprint.",
  ItemInSprint: "This item, or the Story it belongs to, is in a Sprint. Take it out of the Sprint first.",
  ItemNotInSprint: "This item is not in that Sprint.",
  SprintNotPlanned: "Only a planned Sprint can be edited or started, and an item in a running Sprint can't move straight into another Sprint. Take it out first.",
  OnlyStoriesAndBugsInSprints: "Only a Story or a Bug goes into a Sprint. A Task goes with its Story.",
  AssigneeNotTeamMember: "Only an active Team Member of this Project can be an Assignee.",
  EpicsHaveNoAssignee: "An Epic has no Assignee or Timeline.",
  ItemHasNoSprint: "Put this item in a Sprint before setting its Timeline.",
  SprintClosed: "This Sprint is closed, so its items, Assignees, and Timelines can't change.",
  TimelineOutOfOrder: "The start date can't be after the due date.",
  TimelineOutsideSprint: "A Timeline must start and end inside the Sprint's dates.",
  StoryHasNoTimeline: "Set the Story's Timeline first. A Task's Timeline must be inside it.",
  TimelineOutsideStory: "A Task's Timeline must be inside its Story's Timeline.",
  TimelineExcludesTasks: "This Timeline would leave a Task outside it. Change the Task's Timeline first.",
  SprintDatesExcludeTimelines: "These dates would leave a Timeline outside the Sprint. Change that Timeline first.",
  SprintItemsIncomplete: "Every Story and Bug needs an Assignee and a Timeline before the Sprint can start.",
  AssignmentRequired: "An item added to a running Sprint needs an Assignee and a Timeline.",
  ItemDone: "A Done item stays in its Sprint.",
  AnotherSprintActive: "Another Sprint in this Project is active. Close it before you start this one.",
  ItemNotInActiveSprint: "Only Stories, Bugs, and Tasks in the active Sprint move on the Board.",
  NotAssigneeOrScrumMaster: "Only the Assignee or the Scrum Master can move this item.",
  AcceptanceRequired: "A Story or Bug reaches Done only when the Product Owner accepts it.",
  StatusSetByAcceptance: "A Story or Bug in In Review or Done changes only by the Product Owner's decision.",
  StoryHasOpenTasks: "Every Task must be Done before the Story can enter In Review.",
  StoryClosedToTaskMoves: "This Story is In Review or Done, so its Tasks can't move.",
  ItemNotInReview: "Only an item in In Review can be accepted or sent back.",
  OnlyStoriesAndBugsAreAccepted: "Only a Story or a Bug is accepted. A Task is Done when its Assignee finishes it, and an Epic follows its Stories.",
  SprintNotActive: "Only the active Sprint can be closed.",
  SprintNotStarted: "A planned Sprint has no Burndown or Retrospective yet. Start the Sprint first.",
  DestinationsMissing: "Every unfinished item needs a destination before the Sprint can close.",
  DestinationNotPlanned: "An unfinished item can only go to a planned Sprint of this Project or to the Backlog.",
  BlockedReasonRequired: "Give a reason of 1 to 1000 characters.",
  ItemAlreadyBlocked: "This item is already Blocked. Remove the mark before giving a new reason.",
  ItemAlreadyDone: "A Done item can't be marked Blocked.",
  InvalidRetrospectiveEntry: "An entry needs some text, and at most 5000 characters.",
  NotEntryAuthor: "Only the author can edit or delete an entry.",
  LastAdministrator:
    "The tool needs at least one active Administrator. Make someone else an Administrator first.",
};

const missingLabels: Record<MissingPiece, string> = {
  description: "a description",
  acceptance_criteria: "an acceptance criterion",
  steps_to_reproduce: "steps to reproduce",
  story_points: "Story Points",
};

const assignmentLabels: Record<AssignmentPiece, string> = { assignee: "no Assignee", timeline: "no Timeline" };

export function refusalMessage(refusal: RefusalName, details: RefusalDetails = {}): string {
  if (refusal === "ItemNotReady" && details.missing?.length) {
    return `This item is not Ready, so it can't enter a Sprint. It needs ${details.missing.map((piece) => missingLabels[piece]).join(", ")}.`;
  }
  if (refusal === "SprintItemsIncomplete" && details.incomplete?.length) {
    const lacking = details.incomplete.map((item) => `${item.key} (${item.missing.map((piece) => assignmentLabels[piece]).join(" and ")})`);
    return `${messages[refusal]} Still needed: ${lacking.join(", ")}.`;
  }
  if (refusal === "StoryHasOpenTasks" && details.openTasks?.length) {
    return `${messages[refusal]} Still open: ${details.openTasks.map((task) => `${task.key} ${task.title}`).join(", ")}.`;
  }
  if (refusal === "DestinationsMissing" && details.unplaced?.length) {
    return `${messages[refusal]} Still needed: ${details.unplaced.map((item) => item.key).join(", ")}.`;
  }
  if (details.conflicts?.length) return `${messages[refusal]} Affected: ${details.conflicts.join(", ")}.`;
  return messages[refusal];
}

export const failureMessage = (failure: unknown, fallback: string): string =>
  failure instanceof RefusalError ? refusalMessage(failure.refusal, failure.details) : fallback;

export const reportFailure = (setError: (message: string) => void) => (fallback: string) => (failure: unknown) =>
  setError(failureMessage(failure, fallback));

export function signInErrorMessage(code: string | undefined): string | null {
  if (!code) return null;
  const refusal = RefusalNameSchema.safeParse(code);
  return refusal.success ? messages[refusal.data] : "Sign-in failed. Try again.";
}
