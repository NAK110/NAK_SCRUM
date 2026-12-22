import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiContract, type MembershipRole, type Project } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { callApi, directoryQuery, projectQuery, projectsQuery } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";
import { Select } from "@/components/ui/select";

const roleLabels: Record<MembershipRole, string> = {
  product_owner: "Product Owner",
  scrum_master: "Scrum Master",
  team_member: "Team Member",
};

function PersonPicker({
  label,
  button,
  excludeIds,
  onPick,
}: {
  label: string;
  button: string;
  excludeIds: number[];
  onPick: (personId: number) => void;
}) {
  const { data: directory } = useQuery(directoryQuery);
  const [personId, setPersonId] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    onPick(Number(personId));
    setPersonId("");
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap gap-2">
      <Select className="max-w-full" required aria-label={label} value={personId} onChange={(e) => setPersonId(e.target.value)}>
        <option value="">{label}</option>
        {directory?.people
          .filter((person) => !excludeIds.includes(person.id))
          .map((person) => (
            <option key={person.id} value={person.id}>
              {person.name} ({person.email})
            </option>
          ))}
      </Select>
      <Button type="submit" variant="outline">
        {button}
      </Button>
    </form>
  );
}

export function MembersSection({ project, isAdministrator }: { project: Project; isAdministrator: boolean }) {
  const projectId = project.id;
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const run = useMutation({
    mutationFn: (action: () => Promise<Project>) => action(),
    onSuccess: (updated) => {
      setError(null);
      queryClient.setQueryData(projectQuery(projectId).queryKey, updated);
      return queryClient.invalidateQueries({ queryKey: projectsQuery.queryKey });
    },
    onError: (failure) =>
      setError(failureMessage(failure, "Something went wrong. Try again.")),
  });

  const isScrumMaster = project.myRole === "scrum_master";
  const memberIds = project.members.map((member) => member.personId);
  const leaderIds = project.members.filter((member) => member.role !== "team_member").map((member) => member.personId);

  return (
    <>
      <p className="text-sm">
        Sprints last {project.sprintLengthDays} days.{" "}
        {project.myRole ? `You are the ${roleLabels[project.myRole]}.` : "You can read this Project as an Administrator."}
      </p>

      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}

      {/* * A phone has no room for four columns, so each member stacks there and Remove stays on screen. */}
      <Table className="max-sm:block">
        <TableHeader className="max-sm:sr-only">
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Role</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="max-sm:block">
          {project.members.map((member) => (
            <TableRow key={member.personId} className="max-sm:block max-sm:py-2">
              <TableCell className="whitespace-normal wrap-anywhere max-sm:block max-sm:py-0.5">{member.name}</TableCell>
              <TableCell className="whitespace-normal wrap-anywhere max-sm:block max-sm:py-0.5">{member.email}</TableCell>
              <TableCell className="max-sm:block max-sm:py-0.5">{roleLabels[member.role]}</TableCell>
              <TableCell className="text-right max-sm:block max-sm:py-0.5 max-sm:text-left">
                {isScrumMaster && member.role === "team_member" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      run.mutate(() =>
                        callApi(apiContract.removeTeamMember, { id: projectId, body: { personId: member.personId } }),
                      )
                    }
                  >
                    Remove
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {isScrumMaster && (
        <PersonPicker
          label="Add a Team Member"
          button="Add"
          excludeIds={memberIds}
          onPick={(personId) =>
            run.mutate(() => callApi(apiContract.addTeamMember, { id: projectId, body: { personId } }))
          }
        />
      )}

      {isAdministrator && (
        <section className="space-y-2">
          <h2 className="font-semibold">Replace a role</h2>
          <p className="text-sm">The person who is replaced becomes a Team Member.</p>
          <PersonPicker
            label="New Product Owner"
            button="Replace Product Owner"
            excludeIds={leaderIds}
            onPick={(personId) =>
              run.mutate(() => callApi(apiContract.replaceProductOwner, { id: projectId, body: { personId } }))
            }
          />
          <PersonPicker
            label="New Scrum Master"
            button="Replace Scrum Master"
            excludeIds={leaderIds}
            onPick={(personId) =>
              run.mutate(() => callApi(apiContract.replaceScrumMaster, { id: projectId, body: { personId } }))
            }
          />
        </section>
      )}
    </>
  );
}
