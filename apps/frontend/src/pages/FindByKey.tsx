import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { workItemQuery } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";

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
      setError(failureMessage(failure, "The Work Item could not be loaded."));
      return;
    }
    setError(null);
    await navigate({ to: "/work-items/$key", params: { key: normalized } });
  }

  return (
    <form onSubmit={submit} className="w-72 max-w-full space-y-1">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            required
            aria-label="Work Item key"
            placeholder="Open by key, such as NAK-12"
            value={key}
            onChange={(event) => setKey(event.target.value)}
            className="h-9 bg-card pl-8"
          />
        </div>
        <Button type="submit" variant="outline" size="lg" className="bg-card">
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
