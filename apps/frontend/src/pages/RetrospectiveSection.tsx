import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiContract, writtenTextMaxLength, RetrospectiveHeadingSchema, type Project, type RetrospectiveEntry, type RetrospectiveHeading } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { callApi, retrospectiveQuery } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";
import { phnomPenhTime } from "@/lib/phnom-penh-time";
import { statusTones } from "@/lib/status-tones";
import { cn } from "@/lib/utils";

const headings: Record<RetrospectiveHeading, { title: string; dot: string }> = {
  went_well: { title: "What went well", dot: statusTones.done.dot },
  didnt_go_well: { title: "What didn't", dot: statusTones.in_review.dot },
  actions: { title: "Actions", dot: statusTones.in_progress.dot },
};

// * Every change on this page reloads the Project's Retrospectives, and shows why when it is refused.
function useEntryChange<Input>(projectId: number, mutationFn: (input: Input) => Promise<unknown>, fallback: string, onDone: () => void) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn,
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["projects", projectId, "retrospective"] });
      onDone();
    },
    onError: (failure) => setError(failureMessage(failure, fallback)),
  });

  const alert = error && (
    <p role="alert" className="text-sm text-red-900">
      {error}
    </p>
  );

  return { ...mutation, alert };
}

function EntryForm({
  label,
  submitLabel,
  initialText = "",
  pending,
  onSubmit,
  onCancel,
}: {
  label: string;
  submitLabel: string;
  initialText?: string;
  pending: boolean;
  onSubmit: (text: string, clear: () => void) => void;
  onCancel?: () => void;
}) {
  const [text, setText] = useState(initialText);

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit(text, () => setText(""));
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <Textarea
        aria-label={label}
        placeholder="Add an entry"
        className="bg-card"
        required
        maxLength={writtenTextMaxLength}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="flex gap-2">
        <Button type="submit" variant="outline" className="bg-card" disabled={pending}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

function EntryItem({ entry, projectId }: { entry: RetrospectiveEntry; projectId: number }) {
  const [mode, setMode] = useState<"read" | "edit" | "delete">("read");
  const read = () => setMode("read");
  const save = useEntryChange(
    projectId,
    (text: string) => callApi(apiContract.editRetrospectiveEntry, { id: entry.id, body: { text } }),
    "The entry could not be saved.",
    read,
  );
  const remove = useEntryChange(
    projectId,
    () => callApi(apiContract.deleteRetrospectiveEntry, { id: entry.id }),
    "The entry could not be deleted.",
    read,
  );

  return (
    <li>
      <Card size="sm" className="gap-2 px-3">
        {save.alert}
        {remove.alert}
        {mode === "edit" ? (
          <EntryForm label="Edit entry" submitLabel="Save entry" initialText={entry.text} pending={save.isPending} onSubmit={(text) => save.mutate(text)} onCancel={read} />
        ) : (
          <p className="whitespace-pre-wrap">{entry.text}</p>
        )}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <Avatar name={entry.author.name} />
          <span className="font-medium text-foreground">{entry.author.name}</span>
          <time dateTime={entry.createdAt}>{phnomPenhTime.format(new Date(entry.createdAt))}</time>
          {entry.editedAt && <span title={phnomPenhTime.format(new Date(entry.editedAt))}>(edited)</span>}
          {entry.canChange && mode === "read" && (
            <div className="ml-auto flex gap-1">
              <Button variant="ghost" size="xs" onClick={() => setMode("edit")}>
                Edit
              </Button>
              <Button variant="ghost" size="xs" onClick={() => setMode("delete")}>
                Delete
              </Button>
            </div>
          )}
        </div>
        {mode === "delete" && (
          <div className="flex flex-wrap items-center gap-2">
            <span>Delete this entry?</span>
            <Button variant="destructive" size="xs" disabled={remove.isPending} onClick={() => remove.mutate()}>
              Confirm delete
            </Button>
            <Button variant="outline" size="xs" onClick={read}>
              Keep it
            </Button>
          </div>
        )}
      </Card>
    </li>
  );
}

function HeadingSection({
  heading,
  entries,
  projectId,
  sprintId,
  canAdd,
}: {
  heading: RetrospectiveHeading;
  entries: RetrospectiveEntry[];
  projectId: number;
  sprintId: number;
  canAdd: boolean;
}) {
  const [draftKey, setDraftKey] = useState(0);
  const add = useEntryChange(
    projectId,
    (text: string) => callApi(apiContract.addRetrospectiveEntry, { id: sprintId, body: { heading, text } }),
    "The entry could not be added.",
    () => setDraftKey((current) => current + 1),
  );
  const { title, dot } = headings[heading];

  return (
    <section aria-labelledby={`${heading}-heading`} className="min-w-0 space-y-2 rounded-xl bg-muted p-3">
      <h2 id={`${heading}-heading`} className="flex items-center gap-2 font-semibold">
        <span aria-hidden="true" className={cn("size-2 rounded-full", dot)} />
        {title}
      </h2>
      {entries.length === 0 && <p className="text-muted-foreground">No entries yet.</p>}
      <ul className="space-y-2">
        {entries.map((entry) => (
          <EntryItem key={entry.id} entry={entry} projectId={projectId} />
        ))}
      </ul>
      {add.alert}
      {canAdd && (
        <EntryForm key={draftKey} label={`New entry under ${title}`} submitLabel="Add entry" pending={add.isPending} onSubmit={(text) => add.mutate(text)} />
      )}
    </section>
  );
}

export function RetrospectiveSection({ project }: { project: Project }) {
  const [picked, setPicked] = useState<number>();
  const { data, error } = useQuery({ ...retrospectiveQuery(project.id, picked), retry: false, placeholderData: keepPreviousData });
  const sprint = data?.sprint;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 text-sm wrap-anywhere">
      <PageHeader project={project} title="Retrospective">
        {sprint && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Select aria-label="Sprint" className="w-full max-w-xs" value={sprint.id} onChange={(event) => setPicked(Number(event.target.value))}>
              {data.sprints.map((each) => (
                <option key={each.id} value={each.id}>
                  {each.name} ({each.state === "active" ? "Active" : "Closed"})
                </option>
              ))}
            </Select>
            <p className="text-xs text-muted-foreground">Times are in Phnom Penh time.</p>
          </div>
        )}
      </PageHeader>
      {error && <p role="alert">{failureMessage(error, "The Retrospective could not be loaded.")}</p>}
      {data && !sprint && <p>This Project has no active or closed Sprint yet. A Retrospective opens when a Sprint starts.</p>}
      {data && sprint && (
        <div className="grid items-start gap-4 lg:grid-cols-3">
          {RetrospectiveHeadingSchema.options.map((heading) => (
            <HeadingSection
              key={`${sprint.id}-${heading}`}
              heading={heading}
              entries={data.entries.filter((entry) => entry.heading === heading)}
              projectId={project.id}
              sprintId={sprint.id}
              canAdd={data.canAdd}
            />
          ))}
        </div>
      )}
    </div>
  );
}
