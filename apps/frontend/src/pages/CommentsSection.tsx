import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiContract, type Comment, type CommentInput, type PersonRef } from "@nak/shared";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { callApi, commentsQuery, RefusalError } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { CommentEditor } from "@/pages/CommentEditor";

const phnomPenhTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Phnom_Penh",
});

function CommentItem({
  comment,
  mentionable,
  workItemKey,
}: {
  comment: Comment;
  mentionable: PersonRef[];
  workItemKey: string;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (input: CommentInput) => callApi(apiContract.editComment, { id: comment.id, body: input }),
    onSuccess: async () => {
      setError(null);
      setEditing(false);
      await queryClient.invalidateQueries({ queryKey: commentsQuery(workItemKey).queryKey });
    },
    onError: (failure) =>
      setError(failure instanceof RefusalError ? refusalMessage(failure.refusal) : "The comment could not be saved."),
  });

  return (
    <li className="space-y-2 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-semibold">{comment.author.name}</span>
        <time dateTime={comment.createdAt} className="text-muted-foreground">
          {phnomPenhTime.format(new Date(comment.createdAt))}
        </time>
        {comment.editedAt && (
          <span className="text-muted-foreground" title={phnomPenhTime.format(new Date(comment.editedAt))}>
            (edited)
          </span>
        )}
        {comment.canEdit && !editing && (
          <Button variant="ghost" size="xs" onClick={() => setEditing(true)}>
            Edit
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-red-900">
          {error}
        </p>
      )}
      {editing ? (
        <CommentEditor
          label="Edit comment"
          submitLabel="Save comment"
          initialBody={comment.body}
          initialMentions={comment.mentions}
          mentionable={mentionable}
          pending={save.isPending}
          onSubmit={(input) => save.mutate(input)}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <p className="whitespace-pre-wrap">{comment.body}</p>
      )}
    </li>
  );
}

export function CommentsSection({ workItemKey }: { workItemKey: string }) {
  const queryClient = useQueryClient();
  const { data } = useQuery(commentsQuery(workItemKey));
  const [error, setError] = useState<string | null>(null);
  const [editorKey, setEditorKey] = useState(0);

  const add = useMutation({
    mutationFn: (input: CommentInput) => callApi(apiContract.addComment, { id: workItemKey, body: input }),
    onSuccess: async () => {
      setError(null);
      setEditorKey((current) => current + 1);
      await queryClient.invalidateQueries({ queryKey: commentsQuery(workItemKey).queryKey });
    },
    onError: (failure) =>
      setError(failure instanceof RefusalError ? refusalMessage(failure.refusal) : "The comment could not be added."),
  });

  if (!data) return null;

  return (
    <section aria-labelledby="comments-heading" className="space-y-3">
      <h2 id="comments-heading" className="font-semibold">
        Comments
      </h2>
      <p className="text-xs text-muted-foreground">Times are in Phnom Penh time.</p>
      {data.comments.length === 0 && <p className="text-sm">No comments yet.</p>}
      <ul className="space-y-2">
        {data.comments.map((comment) => (
          <CommentItem key={comment.id} comment={comment} mentionable={data.mentionable} workItemKey={workItemKey} />
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-red-900">
          {error}
        </p>
      )}
      {data.canComment && (
        <CommentEditor
          key={editorKey}
          label="New comment"
          submitLabel="Add comment"
          mentionable={data.mentionable}
          pending={add.isPending}
          onSubmit={(input) => add.mutate(input)}
        />
      )}
    </section>
  );
}
