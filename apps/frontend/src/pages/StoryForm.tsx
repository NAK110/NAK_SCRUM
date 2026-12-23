import type { StoryContent } from "@nak/shared";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type Criterion = { id: number; text: string };

type StoryFormProps = {
  initial?: StoryContent;
  epics: { key: string; title: string }[];
  submitLabel: string;
  pending: boolean;
  onCancel?: () => void;
  onSubmit: (content: StoryContent) => void;
};

export function StoryForm({ initial, epics, submitLabel, pending, onSubmit, onCancel }: StoryFormProps) {
  const nextId = useRef(0);
  const newCriterion = (text: string): Criterion => ({ id: nextId.current++, text });

  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [epicKey, setEpicKey] = useState(initial?.epicKey ?? "");
  const [criteria, setCriteria] = useState(() => (initial?.acceptanceCriteria ?? []).map(newCriterion));

  function move(index: number, by: -1 | 1) {
    setCriteria((current) => {
      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.splice(index + by, 0, moved!);
      return next;
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit({
      title,
      description,
      acceptanceCriteria: criteria.map((criterion) => criterion.text.trim()).filter(Boolean),
      epicKey: epicKey || null,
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
        <Textarea
          maxLength={10000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Epic</span>
        <Select value={epicKey} onChange={(event) => setEpicKey(event.target.value)}>
          <option value="">No Epic</option>
          {epics.map((epic) => (
            <option key={epic.key} value={epic.key}>
              {epic.key} {epic.title}
            </option>
          ))}
        </Select>
      </label>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Acceptance criteria</legend>
        {criteria.map((criterion, index) => (
          <div key={criterion.id} className="flex gap-2">
            <Input
              aria-label={`Acceptance criterion ${index + 1}`}
              maxLength={1000}
              value={criterion.text}
              onChange={(event) =>
                setCriteria((current) =>
                  current.map((item) => (item.id === criterion.id ? { ...item, text: event.target.value } : item)),
                )
              }
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={`Move criterion ${index + 1} up`}
              disabled={index === 0}
              onClick={() => move(index, -1)}
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={`Move criterion ${index + 1} down`}
              disabled={index === criteria.length - 1}
              onClick={() => move(index, 1)}
            >
              <ArrowDown />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={`Remove criterion ${index + 1}`}
              onClick={() => setCriteria((current) => current.filter((item) => item.id !== criterion.id))}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" onClick={() => setCriteria((current) => [...current, newCriterion("")])}>
          Add criterion
        </Button>
      </fieldset>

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
