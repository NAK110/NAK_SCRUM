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
]);

export type RefusalName = z.infer<typeof RefusalNameSchema>;
