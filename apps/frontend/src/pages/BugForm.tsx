import { BugPrioritySchema, type BugContent } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export const priorityLabels = { critical: "Critical", high: "High", medium: "Medium", low: "Low" } as const;

type BugFormProps = {
  initial?: BugContent;
  canSetPriority: boolean;
  submitLabel: string;
  pending: boolean;
  onCancel?: () => void;
  onSubmit: (content: BugContent) => void;
};

export function BugForm({ initial, canSetPriority, submitLabel, pending, onSubmit, onCancel }: BugFormProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [stepsToReproduce, setStepsToReproduce] = useState(initial?.stepsToReproduce ?? "");
  const [priority, setPriority] = useState(initial?.priority ?? "");

  function submit(event: FormEvent) {
    event.preventDefault();
    const chosen = BugPrioritySchema.safeParse(priority);
    onSubmit({
      title,
      description,
      stepsToReproduce,
      ...(canSetPriority && { priority: chosen.success ? chosen.data : null }),
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Title</span>
        <Input required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Description</span>
        <Textarea maxLength={10000} value={description} onChange={(event) => setDescription(event.target.value)} />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Steps to reproduce</span>
        <Textarea
          maxLength={10000}
          value={stepsToReproduce}
          onChange={(event) => setStepsToReproduce(event.target.value)}
        />
      </label>

      {canSetPriority && (
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Priority</span>
          <Select value={priority} onChange={(event) => setPriority(event.target.value)}>
            <option value="">No Priority</option>
            {BugPrioritySchema.options.map((option) => (
              <option key={option} value={option}>
                {priorityLabels[option]}
              </option>
            ))}
          </Select>
        </label>
      )}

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
