import { useQuery } from "@tanstack/react-query";
import type { Project } from "@nak/shared";
import type { ReactNode } from "react";
import { projectQuery } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";
import { BackToHome } from "@/pages/BackToHome";

export function ProjectFrame({ projectId, children }: { projectId: number; children: (project: Project) => ReactNode }) {
  const { data: project, error: loadError } = useQuery({ ...projectQuery(projectId), retry: false });

  if (loadError) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <BackToHome />
        <p role="alert">{failureMessage(loadError, "The Project could not be loaded.")}</p>
      </div>
    );
  }
  if (!project) return null;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">
          {project.key} {project.name}
        </h1>
        <BackToHome />
      </header>
      {children(project)}
    </div>
  );
}
