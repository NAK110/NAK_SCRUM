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
]);

export type RefusalName = z.infer<typeof RefusalNameSchema>;
