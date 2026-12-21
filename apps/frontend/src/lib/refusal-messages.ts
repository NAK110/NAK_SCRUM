import { RefusalNameSchema, type RefusalName } from "@nak/shared";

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
  LastAdministrator:
    "The tool needs at least one active Administrator. Make someone else an Administrator first.",
};

export function refusalMessage(refusal: RefusalName): string {
  return messages[refusal];
}

export function signInErrorMessage(code: string | undefined): string | null {
  if (!code) return null;
  const refusal = RefusalNameSchema.safeParse(code);
  return refusal.success ? messages[refusal.data] : "Sign-in failed. Try again.";
}
