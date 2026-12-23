import type { TaskContent } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type TaskFormProps = {
  initial?: TaskContent;
  submitLabel: string;
  pending: boolean;
  onCancel?: () => void;
  onSubmit: (content: TaskContent) => void;
};

export function TaskForm({ initial, submitLabel, pending, onSubmit, onCancel }: TaskFormProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit({ title, description });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Task name</span>
        <Input required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Task details</span>
        <Textarea maxLength={10000} value={description} onChange={(event) => setDescription(event.target.value)} />
      </label>

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" data-cancel onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
