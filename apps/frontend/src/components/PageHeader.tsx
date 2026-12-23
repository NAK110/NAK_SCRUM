import { Link } from "@tanstack/react-router";
import type { Project } from "@nak/shared";
import type { ReactNode } from "react";

export function PageHeader({ project, title, actions, children }: { project?: Project; title: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="space-y-3">
      {project && (
        <p className="text-xs wrap-anywhere text-muted-foreground">
          <Link to="/" className="hover:underline">
            Projects
          </Link>{" "}
          / {project.key} {project.name}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold tracking-tight">{title}</h1>
        {actions}
      </div>
      {children}
    </header>
  );
}
