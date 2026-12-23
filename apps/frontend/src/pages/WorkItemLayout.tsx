import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { WorkItem } from "@nak/shared";
import { Pencil } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { PageHeader } from "@/components/PageHeader";
import { TypeIcon } from "@/components/TypeIcon";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { projectQuery } from "@/lib/api";
import type { ContentEdit } from "@/lib/use-content-edit";
import { ArchiveBar, ArchivedNotice } from "@/pages/ArchiveBar";
import { ShownValue } from "@/pages/HistorySection";

type Props = {
  item: WorkItem;
  parent?: { key: string; title: string } | null;
  edit: ContentEdit;
  reading: ReactNode;
  form: (cancel: () => void) => ReactNode;
  details?: ReactNode;
  children: ReactNode;
};

export function WorkItemLayout({ item, parent, edit, reading, form, details, children }: Props) {
  const { data: project } = useQuery(projectQuery(item.projectId));
  const editButton = useRef<HTMLButtonElement>(null);
  const editing = item.canEdit && edit.editing;

  // * Cancel unmounts with the form, so focus goes back to Edit instead of being lost.
  function cancel() {
    edit.close();
    editButton.current?.focus();
  }

  const main = (
    <div className="min-w-0 space-y-6">
      {edit.error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {edit.error}
        </p>
      )}
      <Card className="px-4">
        {editing ? form(cancel) : reading}
      </Card>
      {edit.refusedDraft !== null && (
        <section aria-labelledby="refused-draft" className="space-y-2 rounded-md border bg-card p-3 text-sm">
          <h2 id="refused-draft" className="font-semibold">
            Your changes that were not saved
          </h2>
          <ShownValue value={edit.refusedDraft} />
        </section>
      )}
      {children}
    </div>
  );

  return (
    // * The columns follow the width of this container, not of the window, because the same view also sits in the Board's drawer.
    <div className="@container mx-auto max-w-6xl space-y-6 p-6">
      <PageHeader
        project={project}
        trail={
          <>
            {parent && (
              <>
                {" / "}
                <Link to="/work-items/$key" params={{ key: parent.key }} className="hover:underline">
                  {parent.key} {parent.title}
                </Link>
              </>
            )}
            {" / "}
            <span className="inline-flex items-center gap-1 align-bottom text-foreground">
              <TypeIcon type={item.type} />
              {item.key}
            </span>
          </>
        }
        title={
          <>
            <span className="sr-only">{item.key} </span>
            {item.title}
          </>
        }
        actions={
          <>
            {item.canEdit && (
              <Button ref={editButton} variant="outline" className="bg-card" aria-expanded={editing} onClick={editing ? edit.close : edit.open}>
                <Pencil />
                Edit
              </Button>
            )}
            <ArchiveBar item={item} />
          </>
        }
      >
        {item.archived && <ArchivedNotice />}
      </PageHeader>

      {details ? (
        <div className="grid grid-cols-1 items-start gap-6 wrap-anywhere @2xl:grid-cols-[minmax(0,1fr)_20rem]">
          {main}
          <aside aria-label="Details" className="min-w-0 space-y-4">
            {details}
          </aside>
        </div>
      ) : (
        <div className="wrap-anywhere">{main}</div>
      )}
    </div>
  );
}
