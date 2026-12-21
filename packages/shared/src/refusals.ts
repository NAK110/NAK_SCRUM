import { z } from "zod";

export const RefusalNameSchema = z.enum([
  "NotInvited",
  "PersonDeactivated",
  "EmailNotVerified",
  "NotSignedIn",
]);

export type RefusalName = z.infer<typeof RefusalNameSchema>;
