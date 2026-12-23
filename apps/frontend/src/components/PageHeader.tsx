import { Link } from "@tanstack/react-router";
import type { Project } from "@nak/shared";
import type { ReactNode } from "react";

export function PageHeader({ project, trail, title, actions, children }: { project?: Project; trail?: ReactNode; title: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="space-y-3">
      {project && (
        <p className="text-xs wrap-anywhere text-muted-foreground">
          <Link to="/" className="hover:underline">
            Projects
          </Link>{" "}
          / {project.key} {project.name}
          {trail}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto min-w-0 text-2xl font-semibold tracking-tight text-balance wrap-anywhere">{title}</h1>
        {actions}
      </div>
      {children}
    </header>
  );
}
