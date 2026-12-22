import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiContract, commentMaxLength, RetrospectiveHeadingSchema, type RetrospectiveEntry, type RetrospectiveHeading } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { callApi, retrospectiveQuery } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";

const headingLabels: Record<RetrospectiveHeading, string> = {
  went_well: "What went well",
  didnt_go_well: "What didn't",
  actions: "Actions",
};

const phnomPenhTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Phnom_Penh",
});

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
      <Textarea aria-label={label} required maxLength={commentMaxLength} value={text} onChange={(event) => setText(event.target.value)} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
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
    <li className="space-y-2 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-semibold">{entry.author.name}</span>
        <time dateTime={entry.createdAt} className="text-muted-foreground">
          {phnomPenhTime.format(new Date(entry.createdAt))}
        </time>
        {entry.editedAt && (
          <span className="text-muted-foreground" title={phnomPenhTime.format(new Date(entry.editedAt))}>
            (edited)
          </span>
        )}
      </div>
      {save.alert}
      {remove.alert}
      {mode === "edit" ? (
        <EntryForm label="Edit entry" submitLabel="Save entry" initialText={entry.text} pending={save.isPending} onSubmit={(text) => save.mutate(text)} onCancel={read} />
      ) : (
        <p className="whitespace-pre-wrap">{entry.text}</p>
      )}
      {entry.canChange && mode === "read" && (
        <div className="flex gap-1">
          <Button variant="ghost" size="xs" onClick={() => setMode("edit")}>
            Edit
          </Button>
          <Button variant="ghost" size="xs" onClick={() => setMode("delete")}>
            Delete
          </Button>
        </div>
      )}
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
  const title = headingLabels[heading];

  return (
    <section aria-labelledby={`${heading}-heading`} className="space-y-2">
      <h3 id={`${heading}-heading`} className="font-semibold">
        {title}
      </h3>
      {entries.length === 0 && <p className="text-sm text-muted-foreground">No entries yet.</p>}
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

export function RetrospectiveSection({ projectId }: { projectId: number }) {
  const [picked, setPicked] = useState<number>();
  const { data, error } = useQuery({ ...retrospectiveQuery(projectId, picked), retry: false, placeholderData: keepPreviousData });

  if (error) return <p role="alert">{failureMessage(error, "The Retrospective could not be loaded.")}</p>;
  if (!data) return null;

  const { sprint } = data;

  return (
    <section aria-labelledby="retrospective-heading" className="space-y-4 wrap-anywhere">
      <h2 id="retrospective-heading" className="font-semibold">
        Retrospective
      </h2>
      {!sprint ? (
        <p className="text-sm">This Project has no active or closed Sprint yet. A Retrospective opens when a Sprint starts.</p>
      ) : (
        <>
          {/* * A label wrapped around the select would read its options as part of its name. */}
          <div className="flex flex-col gap-1 text-sm font-medium">
            <label htmlFor="retrospective-sprint">Sprint</label>
            <Select id="retrospective-sprint" className="w-full max-w-xs" value={sprint.id} onChange={(event) => setPicked(Number(event.target.value))}>
              {data.sprints.map((each) => (
                <option key={each.id} value={each.id}>
                  {each.name} ({each.state === "active" ? "Active" : "Closed"})
                </option>
              ))}
            </Select>
          </div>
          <p className="text-xs text-muted-foreground">Times are in Phnom Penh time.</p>
          {RetrospectiveHeadingSchema.options.map((heading) => (
            <HeadingSection
              key={`${sprint.id}-${heading}`}
              heading={heading}
              entries={data.entries.filter((entry) => entry.heading === heading)}
              projectId={projectId}
              sprintId={sprint.id}
              canAdd={data.canAdd}
            />
          ))}
        </>
      )}
    </section>
  );
}
