import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract } from "@nak/shared";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { callApi, directoryQuery, projectsQuery, RefusalError } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="max-w-64 text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

function NewProjectForm() {
  const queryClient = useQueryClient();
  const { data: directory } = useQuery(directoryQuery);
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [sprintLengthDays, setSprintLengthDays] = useState("14");
  const [productOwnerId, setProductOwnerId] = useState("");
  const [scrumMasterId, setScrumMasterId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      callApi(apiContract.createProject, {
        body: {
          name,
          key,
          sprintLengthDays: Number(sprintLengthDays),
          productOwnerId: Number(productOwnerId),
          scrumMasterId: Number(scrumMasterId),
        },
      }),
    onSuccess: async () => {
      setError(null);
      setName("");
      setKey("");
      await queryClient.invalidateQueries({ queryKey: projectsQuery.queryKey });
    },
    onError: (failure) =>
      setError(
        failure instanceof RefusalError
          ? refusalMessage(failure.refusal)
          : "The key must be 2 to 10 capital letters or digits and start with a letter, and a Sprint lasts 1 to 28 days.",
      ),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    create.mutate();
  }

  const peopleOptions = (excludeId: string) => (
    <>
      <option value="">Choose a person</option>
      {directory?.people
        .filter((person) => String(person.id) !== excludeId)
        .map((person) => (
          <option key={person.id} value={person.id}>
            {person.name} ({person.email})
          </option>
        ))}
    </>
  );

  return (
    <form onSubmit={submit} className="space-y-4 rounded-md border p-4">
      <h2 className="font-semibold">New Project</h2>
      <div className="flex flex-wrap gap-4">
        <Field label="Project name">
          <Input required value={name} onChange={(e) => setName(e.target.value)} className="w-56" />
        </Field>
        <Field label="Project key" hint="2 to 10 capital letters or digits, such as NAK. It starts every item number.">
          <Input required value={key} onChange={(e) => setKey(e.target.value)} className="w-28" />
        </Field>
        <Field label="Sprint length (days)" hint="Between 1 and 28. Two weeks is 14.">
          <Input
            required
            type="number"
            min={1}
            max={28}
            value={sprintLengthDays}
            onChange={(e) => setSprintLengthDays(e.target.value)}
            className="w-24"
          />
        </Field>
      </div>
      <div className="flex flex-wrap gap-4">
        <Field label="Product Owner" hint="Decides what the Project needs.">
          <Select required value={productOwnerId} onChange={(e) => setProductOwnerId(e.target.value)}>
            {peopleOptions(scrumMasterId)}
          </Select>
        </Field>
        <Field label="Scrum Master" hint="Runs the Sprints and manages the team.">
          <Select required value={scrumMasterId} onChange={(e) => setScrumMasterId(e.target.value)}>
            {peopleOptions(productOwnerId)}
          </Select>
        </Field>
      </div>
      <Button type="submit">Create Project</Button>
      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}
    </form>
  );
}

export function ProjectsSection({ isAdministrator }: { isAdministrator: boolean }) {
  const { data } = useQuery(projectsQuery);

  return (
    <section className="mt-6 space-y-4">
      <h2 className="text-lg font-semibold">{isAdministrator ? "Projects" : "Your Projects"}</h2>
      {data?.projects.length === 0 && <p className="text-sm">You are not in any Project yet.</p>}
      <ul className="space-y-2">
        {data?.projects.map((project) => (
          <li key={project.id}>
            <Link to="/projects/$projectId/backlog" params={{ projectId: String(project.id) }} className="underline">
              {project.key} {project.name}
            </Link>
          </li>
        ))}
      </ul>
      {isAdministrator && <NewProjectForm />}
    </section>
  );
}
