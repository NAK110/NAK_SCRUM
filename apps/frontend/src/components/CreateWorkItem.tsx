import { Dialog } from "@base-ui/react/dialog";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import type { Project } from "@nak/shared";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { backlogQuery } from "@/lib/api";
import { NewWorkItem } from "@/pages/NewWorkItem";

function CreateForm({ projects, onLeave }: { projects: Project[]; onLeave: () => void }) {
  const current = Number(useParams({ strict: false }).projectId);
  const [projectId, setProjectId] = useState(() => (projects.find((project) => project.id === current) ?? projects[0]!).id);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const { data: backlog } = useQuery(backlogQuery(projectId));

  return (
    <div className="space-y-4">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Project</span>
        <Select
          value={String(projectId)}
          onChange={(event) => {
            setProjectId(Number(event.target.value));
            setCreatedKey(null);
          }}
        >
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.key} {project.name}
            </option>
          ))}
        </Select>
      </label>
      {createdKey && (
        <p role="status" className="rounded-md border bg-muted p-3 text-sm">
          Created{" "}
          <Link to="/work-items/$key" params={{ key: createdKey }} className="underline" onClick={onLeave}>
            {createdKey}
          </Link>
        </p>
      )}
      {backlog && !backlog.canWrite && !backlog.canReportBug && <p className="text-sm">You can't add Work Items to this Project.</p>}
      <NewWorkItem key={projectId} projectId={projectId} onCreated={setCreatedKey} />
    </div>
  );
}

export function CreateWorkItem({ projects, className, labelClassName, label = "Create" }: { projects: Project[]; className?: string; labelClassName?: string; label?: string }) {
  const [open, setOpen] = useState(false);

  return (
    // * A click outside does not close the dialog, because that would throw away a half-written Work Item.
    <Dialog.Root open={open} onOpenChange={setOpen} disablePointerDismissal>
      <Dialog.Trigger render={<Button className={className} title={label} />}>
        <Plus className="size-5 shrink-0" />
        <span className={labelClassName}>{label}</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="drawer-backdrop fixed inset-0 bg-black/20" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 max-h-[90dvh] w-[36rem] max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-auto rounded-xl bg-background p-6 shadow-xl transition-[opacity,scale] duration-200 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="text-lg font-semibold">Create a Work Item</Dialog.Title>
            <Dialog.Close render={<Button variant="outline" />}>Close</Dialog.Close>
          </div>
          <CreateForm projects={projects} onLeave={() => setOpen(false)} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
