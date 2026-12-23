import { useQuery } from "@tanstack/react-query";
import type { Person } from "@nak/shared";
import { FolderKanban } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { projectsQuery } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";
import { FindByKey } from "@/pages/FindByKey";
import { NeedsYou } from "@/pages/NeedsYou";
import { NewProject } from "@/pages/NewProject";
import { ProjectCard } from "@/pages/ProjectCard";

export function HomePage({ person }: { person: Person }) {
  const { data, error: loadError } = useQuery({ ...projectsQuery, retry: false });

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 text-sm">
      <PageHeader
        title={person.isAdministrator ? "Projects" : "Your Projects"}
        actions={
          <>
            <FindByKey />
            {person.isAdministrator && <NewProject />}
          </>
        }
      />

      {loadError && <p role="alert">{failureMessage(loadError, "The Projects could not be loaded.")}</p>}
      {data?.projects.length === 0 ? (
        <Card className="items-center px-6 py-12 text-center">
          <FolderKanban aria-hidden="true" className="size-8 text-muted-foreground" />
          <p className="font-medium">You are not in any Project yet.</p>
          <p className="text-muted-foreground">{person.isAdministrator ? "Create the first one with New Project." : "An Administrator or a Scrum Master can add you to one."}</p>
        </Card>
      ) : (
        data && (
          <>
            <NeedsYou />
            <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {data.projects.map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </div>
          </>
        )
      )}
    </div>
  );
}
