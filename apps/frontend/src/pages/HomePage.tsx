import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import type { Person } from "@nak/shared";
import { Button } from "@/components/ui/button";
import { authClient, configQuery } from "@/lib/api";
import { FindByKey } from "@/pages/FindByKey";
import { NotificationsLink } from "@/pages/NotificationsLink";
import { ProjectsSection } from "@/pages/ProjectsSection";

export function HomePage({ person }: { person: Person }) {
  const { data: config } = useQuery(configQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function signOut() {
    await authClient.signOut();
    queryClient.clear();
    await navigate({ to: "/sign-in" });
  }

  return (
    <div className="mx-auto max-w-3xl p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{config?.appName}</h1>
        <div className="flex items-center gap-3">
          <Link to="/my-work" className="text-sm underline">
            My Work
          </Link>
          <Link to="/awaiting-acceptance" className="text-sm underline">
            Waiting for Acceptance
          </Link>
          <NotificationsLink />
          {person.isAdministrator && (
            <Link to="/people" className="text-sm underline">
              People
            </Link>
          )}
          <span>{person.name}</span>
          <Button variant="outline" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </header>
      <FindByKey />
      <ProjectsSection isAdministrator={person.isAdministrator} />
    </div>
  );
}
