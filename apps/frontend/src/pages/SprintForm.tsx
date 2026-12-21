import type { SprintContent } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type SprintFormProps = {
  initial?: SprintContent;
  submitLabel: string;
  pending: boolean;
  onSubmit: (content: SprintContent) => void;
  onCancel?: () => void;
};

export function SprintForm({ initial, submitLabel, pending, onSubmit, onCancel }: SprintFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [goal, setGoal] = useState(initial?.goal ?? "");
  const [startDate, setStartDate] = useState(initial?.startDate ?? "");

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit({ name, goal, startDate });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Sprint name</span>
        <Input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Sprint goal</span>
        <Textarea required maxLength={1000} value={goal} onChange={(event) => setGoal(event.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Start date</span>
        <Input required type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
      </label>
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
