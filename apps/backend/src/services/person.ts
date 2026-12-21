import type { Person, PersonListItem, PersonStatus } from "@nak/shared";
import type { InvitationRecord, PersonRow } from "../repositories";

export type Actor = { id: number };

export function pendingInvitation(row: PersonRow): InvitationRecord | undefined {
  return row.invitations.find((invitation) => !invitation.acceptedAt && !invitation.cancelledAt);
}

export function statusOf(row: PersonRow): PersonStatus {
  if (row.deactivatedAt) return "deactivated";
  if (pendingInvitation(row)) return "invited";
  const invited = row.invitations.length > 0;
  const everAccepted = row.invitations.some((invitation) => invitation.acceptedAt);
  return invited && !everAccepted ? "invitation_cancelled" : "active";
}

export function toPerson(row: Pick<PersonRow, "id" | "name" | "email" | "isAdministrator">): Person {
  return { id: row.id, name: row.name, email: row.email, isAdministrator: row.isAdministrator };
}

export function toListItem(row: PersonRow): PersonListItem {
  return { ...toPerson(row), status: statusOf(row), invitationId: pendingInvitation(row)?.id ?? null };
}
