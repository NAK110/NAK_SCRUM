import { z } from "zod";

export const RefusalNameSchema = z.enum([
  "NotInvited",
  "PersonDeactivated",
  "EmailNotVerified",
  "NotSignedIn",
  "NotAdministrator",
  "NotFound",
  "PersonAlreadyExists",
  "InvitationNotPending",
  "LastAdministrator",
  "ProjectKeyTaken",
  "NotProjectMember",
  "NotScrumMaster",
  "PersonAlreadyMember",
  "PersonHoldsAnotherRole",
  "NotTeamMember",
  "NotProductOwnerOrScrumMaster",
  "OutdatedVersion",
  "InvalidComment",
  "NotCommentAuthor",
  "MentionNotProjectMember",
  "NotScrumMasterOrTeamMember",
  "OnlyStoriesHaveTasks",
  "StoryNotOpenForTasks",
  "NotBugReporterProductOwnerOrScrumMaster",
  "OnlyStoriesAndBugsHaveStoryPoints",
  "NotProductOwner",
  "ItemArchived",
  "EpicHasStories",
]);

export type RefusalName = z.infer<typeof RefusalNameSchema>;
