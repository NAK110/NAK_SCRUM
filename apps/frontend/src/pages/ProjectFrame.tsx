import { useQuery } from "@tanstack/react-query";
import type { Project } from "@nak/shared";
import type { ReactNode } from "react";
import { projectQuery } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";

export function ProjectFrame({ projectId, bare, children }: { projectId: number; bare?: boolean; children: (project: Project) => ReactNode }) {
  const { data: project, error: loadError } = useQuery({ ...projectQuery(projectId), retry: false });

  if (loadError) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <p role="alert">{failureMessage(loadError, "The Project could not be loaded.")}</p>
      </div>
    );
  }
  if (!project) return null;
  if (bare) return children(project);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <h1 className="text-xl font-semibold">
        {project.key} {project.name}
      </h1>
      {children(project)}
    </div>
  );
}
