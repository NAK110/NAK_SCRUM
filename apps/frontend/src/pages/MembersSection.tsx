import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiContract, type MembershipRole, type Project, type ProjectMember } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { callApi, directoryQuery, projectQuery, projectsQuery } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";
import { SprintSheet } from "@/pages/SprintSheet";

const roleLabels: Record<MembershipRole, string> = {
  product_owner: "Product Owner",
  scrum_master: "Scrum Master",
  team_member: "Team Member",
};

// * One per place an action can be taken from, so a refusal appears beside what caused it.
function useProjectAction(projectId: number, onDone?: () => void) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const action = useMutation({
    mutationFn: (request: () => Promise<Project>) => request(),
    onSuccess: async (updated) => {
      setError(null);
      queryClient.setQueryData(projectQuery(projectId).queryKey, updated);
      await queryClient.invalidateQueries({ queryKey: projectsQuery.queryKey });
      onDone?.();
    },
    onError: (failure) => setError(failureMessage(failure, "Something went wrong. Try again.")),
  });

  return { run: action.mutate, error };
}

const ActionError = ({ children }: { children: string | null }) =>
  children && (
    <p role="alert" className="w-full rounded-md border border-red-300 bg-red-50 p-3 text-red-900">
      {children}
    </p>
  );

function PersonPicker({
  projectId,
  label,
  button,
  excludeIds,
  request,
  onDone,
}: {
  projectId: number;
  label: string;
  button: string;
  excludeIds: number[];
  request: (personId: number) => Promise<Project>;
  onDone?: () => void;
}) {
  const { data: directory } = useQuery(directoryQuery);
  const { run, error } = useProjectAction(projectId, onDone);
  const [personId, setPersonId] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    run(() => request(Number(personId)));
    setPersonId("");
  }

  return (
    <form aria-label={label} onSubmit={submit} className="flex flex-wrap gap-2">
      <ActionError>{error}</ActionError>
      <Select className="min-w-0 flex-1" required aria-label={label} value={personId} onChange={(e) => setPersonId(e.target.value)}>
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

function MemberRow({ projectId, member, canRemove }: { projectId: number; member: ProjectMember; canRemove: boolean }) {
  const { run, error } = useProjectAction(projectId);

  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <Avatar name={member.name} className="size-9 text-xs" />
      <span className="min-w-40 flex-1">
        <span className="block font-medium">{member.name}</span>
        <span className="block text-muted-foreground">{member.email}</span>
      </span>
      <Badge variant={member.role === "team_member" ? "secondary" : "default"}>{roleLabels[member.role]}</Badge>
      {canRemove && (
        // * Kept on rows with nobody to remove, so the role badges stay in one column.
        <span className="w-20 text-right">
          {member.role === "team_member" && (
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Remove ${member.name}`}
              onClick={() => run(() => callApi(apiContract.removeTeamMember, { id: projectId, body: { personId: member.personId } }))}
            >
              Remove
            </Button>
          )}
        </span>
      )}
      <ActionError>{error}</ActionError>
    </li>
  );
}

export function MembersSection({ project, isAdministrator }: { project: Project; isAdministrator: boolean }) {
  const projectId = project.id;
  const isScrumMaster = project.myRole === "scrum_master";
  const memberIds = project.members.map((member) => member.personId);
  const leaderIds = project.members.filter((member) => member.role !== "team_member").map((member) => member.personId);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6 text-sm wrap-anywhere">
      <PageHeader
        project={project}
        title="Members"
        actions={
          isAdministrator && (
            <SprintSheet title="Replace a role" trigger="Replace a role" triggerProps={{ variant: "outline" }}>
              {(close) => (
                <div className="space-y-4">
                  <p className="text-muted-foreground">The person who is replaced becomes a Team Member.</p>
                  <PersonPicker
                    projectId={projectId}
                    label="New Product Owner"
                    button="Replace Product Owner"
                    excludeIds={leaderIds}
                    request={(personId) => callApi(apiContract.replaceProductOwner, { id: projectId, body: { personId } })}
                    onDone={close}
                  />
                  <PersonPicker
                    projectId={projectId}
                    label="New Scrum Master"
                    button="Replace Scrum Master"
                    excludeIds={leaderIds}
                    request={(personId) => callApi(apiContract.replaceScrumMaster, { id: projectId, body: { personId } })}
                    onDone={close}
                  />
                </div>
              )}
            </SprintSheet>
          )
        }
      />
      <p className="text-muted-foreground">
        Sprints last {project.sprintLengthDays} days.{" "}
        {project.myRole ? `You are the ${roleLabels[project.myRole]}.` : "You can read this Project as an Administrator."}
      </p>

      <Card className="gap-0 py-0">
        <ul aria-label="Members" className="divide-y">
          {project.members.map((member) => (
            <MemberRow key={member.personId} projectId={projectId} member={member} canRemove={isScrumMaster} />
          ))}
        </ul>
        {isScrumMaster && (
          <div className="border-t bg-muted/50 p-4">
            <PersonPicker
              projectId={projectId}
              label="Add a Team Member"
              button="Add"
              excludeIds={memberIds}
              request={(personId) => callApi(apiContract.addTeamMember, { id: projectId, body: { personId } })}
            />
          </div>
        )}
      </Card>

    </div>
  );
}
