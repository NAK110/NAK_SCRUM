import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { callApi, directoryQuery, projectsQuery, RefusalError } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";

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

  const people = (
    <>
      <option value="">Choose a person</option>
      {directory?.people.map((person) => (
        <option key={person.id} value={person.id}>
          {person.name} ({person.email})
        </option>
      ))}
    </>
  );

  return (
    <form onSubmit={submit} className="space-y-3 rounded-md border p-4">
      <h2 className="font-semibold">New Project</h2>
      <div className="flex flex-wrap gap-2">
        <Input required aria-label="Project name" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} className="w-56" />
        <Input required aria-label="Project key" placeholder="KEY" value={key} onChange={(e) => setKey(e.target.value)} className="w-28" />
        <Input
          required
          type="number"
          min={1}
          max={28}
          aria-label="Sprint length in days"
          value={sprintLengthDays}
          onChange={(e) => setSprintLengthDays(e.target.value)}
          className="w-24"
        />
        <span className="self-center text-sm">days per Sprint</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <Select required aria-label="Product Owner" value={productOwnerId} onChange={(e) => setProductOwnerId(e.target.value)}>
          {people}
        </Select>
        <Select required aria-label="Scrum Master" value={scrumMasterId} onChange={(e) => setScrumMasterId(e.target.value)}>
          {people}
        </Select>
        <Button type="submit">Create Project</Button>
      </div>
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
            <Link to="/projects/$projectId" params={{ projectId: String(project.id) }} className="underline">
              {project.key} {project.name}
            </Link>
          </li>
        ))}
      </ul>
      {isAdministrator && <NewProjectForm />}
    </section>
  );
}
