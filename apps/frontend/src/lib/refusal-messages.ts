import { RefusalNameSchema, type RefusalName } from "@nak/shared";

const messages: Record<RefusalName, string> = {
  NotInvited: "This Google account has not been invited. Ask an Administrator to invite you.",
  PersonDeactivated: "This account has been deactivated. Ask an Administrator for help.",
  EmailNotVerified: "Google has not verified this email address. Verify it with Google, then try again.",
  NotSignedIn: "You are not signed in.",
  NotAdministrator: "Only an Administrator can do this.",
  NotFound: "That person, invitation, or Project no longer exists. Reload the page.",
  PersonAlreadyExists: "That person already has access or a pending invitation.",
  InvitationNotPending: "That invitation was already used or cancelled.",
  ProjectKeyTaken: "Another Project already uses that key.",
  NotProjectMember: "You are not a member of this Project.",
  NotScrumMaster: "Only this Project's Scrum Master can do this.",
  PersonAlreadyMember: "That person is already in this Project.",
  PersonHoldsAnotherRole: "That person is already the Product Owner or Scrum Master of this Project.",
  NotTeamMember: "Only Team Members can be removed. Replace the Product Owner or Scrum Master instead.",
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
