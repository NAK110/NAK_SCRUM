import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiContract, type Comment, type CommentInput, type PersonRef } from "@nak/shared";
import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { callApi, commentsQuery } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";
import { CommentEditor } from "@/pages/CommentEditor";
import { phnomPenhTime } from "@/lib/phnom-penh-time";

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
      setError(failureMessage(failure, "The comment could not be saved.")),
  });

  return (
    <li className="flex gap-3 text-sm">
      <Avatar name={comment.author.name} className="size-8 text-xs" />
      <div className="min-w-0 flex-1 space-y-1">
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
      </div>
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
      setError(failureMessage(failure, "The comment could not be added.")),
  });

  if (!data) return null;

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Times are in Phnom Penh time.</p>
      {data.comments.length === 0 && <p className="text-sm">No comments yet.</p>}
      <ul className="space-y-4">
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
    </div>
  );
}
