import { useQuery } from "@tanstack/react-query";
import type { Person } from "@nak/shared";
import { configQuery } from "@/lib/api";
import { FindByKey } from "@/pages/FindByKey";
import { ProjectsSection } from "@/pages/ProjectsSection";

export function HomePage({ person }: { person: Person }) {
  const { data: config } = useQuery(configQuery);

  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="text-xl font-semibold">{config?.appName}</h1>
      <FindByKey />
      <ProjectsSection isAdministrator={person.isAdministrator} />
    </div>
  );
}
