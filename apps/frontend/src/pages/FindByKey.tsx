import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function FindByKey() {
  const navigate = useNavigate();
  const [key, setKey] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    await navigate({ to: "/work-items/$key", params: { key: key.trim().toUpperCase() } });
  }

  return (
    <form onSubmit={submit} className="mt-4 flex gap-2">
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
    </form>
  );
}
