import type { CommentInput, PersonRef } from "@nak/shared";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type CommentEditorProps = {
  label: string;
  submitLabel: string;
  initialBody?: string;
  initialMentions?: PersonRef[];
  mentionable: PersonRef[];
  pending: boolean;
  onSubmit: (input: CommentInput) => void;
  onCancel?: () => void;
};

const openMention = /(^|\s)@([^\s@]*)$/;

export function CommentEditor({
  label,
  submitLabel,
  initialBody = "",
  initialMentions = [],
  mentionable,
  pending,
  onSubmit,
  onCancel,
}: CommentEditorProps) {
  const [body, setBody] = useState(initialBody);
  const [caret, setCaret] = useState(initialBody.length);
  const [picked, setPicked] = useState<PersonRef[]>(initialMentions);
  const [highlighted, setHighlighted] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  const typed = openMention.exec(body.slice(0, caret));
  const query = typed?.[2]?.toLowerCase() ?? "";
  const suggestions = typed && !dismissed ? mentionable.filter((person) => person.name.toLowerCase().includes(query)) : [];
  const active = Math.min(highlighted, suggestions.length - 1);

  function update(value: string, position: number) {
    setBody(value);
    setCaret(position);
    setHighlighted(0);
    setDismissed(false);
  }

  function choose(person: PersonRef) {
    const start = caret - (typed?.[2]?.length ?? 0) - 1;
    const inserted = `@${person.name} `;
    update(body.slice(0, start) + inserted + body.slice(caret), start + inserted.length);
    setPicked((current) => (current.some((existing) => existing.id === person.id) ? current : [...current, person]));
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (suggestions.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setHighlighted((active + step + suggestions.length) % suggestions.length);
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      choose(suggestions[active]!);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setDismissed(true);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const mentionIds = picked.filter((person) => body.includes(`@${person.name}`)).map((person) => person.id);
    onSubmit({ body, mentionIds });
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="relative">
        <Textarea
          aria-label={label}
          required
          maxLength={5000}
          value={body}
          onChange={(event) => update(event.target.value, event.target.selectionStart)}
          onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
          onKeyDown={onKeyDown}
        />
        {suggestions.length > 0 && (
          <ul
            role="listbox"
            aria-label="Members to mention"
            className="absolute z-10 mt-1 max-h-48 w-64 overflow-auto rounded-lg border bg-background p-1 text-sm shadow-md"
          >
            {suggestions.map((person, index) => (
              <li
                key={person.id}
                role="option"
                aria-selected={index === active}
                className={`cursor-pointer rounded-md px-2 py-1 ${index === active ? "bg-muted" : ""}`}
                onMouseDown={(event) => {
                  event.preventDefault();
                  choose(person);
                }}
              >
                {person.name}
              </li>
            ))}
          </ul>
        )}
      </div>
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
