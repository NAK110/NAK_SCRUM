import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RefusalError, workItemQuery } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";

export function FindByKey() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const normalized = key.trim().toUpperCase();
    try {
      await queryClient.fetchQuery({ ...workItemQuery(normalized), staleTime: 0 });
    } catch (failure) {
      setError(failure instanceof RefusalError ? refusalMessage(failure.refusal) : "The Work Item could not be loaded.");
      return;
    }
    setError(null);
    await navigate({ to: "/work-items/$key", params: { key: normalized } });
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-2">
      <div className="flex gap-2">
        <Input
          required
          aria-label="Work Item key"
          placeholder="Find a Work Item by key, such as NAK-12"
          value={key}
          onChange={(event) => setKey(event.target.value)}
        />
        <Button type="submit" variant="outline">
          Find
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-900">
          {error}
        </p>
      )}
    </form>
  );
}
