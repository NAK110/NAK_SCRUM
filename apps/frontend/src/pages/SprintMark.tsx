import type { SprintReference } from "@nak/shared";

export function SprintMark({ sprint }: { sprint: SprintReference | null }) {
  return <p className="text-sm">{sprint ? `In ${sprint.name}` : "Not in a Sprint"}</p>;
}
