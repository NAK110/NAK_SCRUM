import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiContract, type MissingPiece, type StoryPoints } from "@nak/shared";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { callApi, RefusalError, workItemQuery } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";

const scale: StoryPoints[] = [1, 2, 3, 5, 8, 13];

const missingLabels: Record<MissingPiece, string> = {
  description: "a description",
  acceptance_criteria: "at least one acceptance criterion",
  steps_to_reproduce: "steps to reproduce",
  story_points: "Story Points",
};

type Props = {
  workItemKey: string;
  storyPoints: number | null;
  missing: MissingPiece[];
  canSet: boolean;
};

export function StoryPointsSection({ workItemKey, storyPoints, missing, canSet }: Props) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (value: StoryPoints) =>
      callApi(apiContract.setStoryPoints, { id: workItemKey, body: { storyPoints: value } }),
    onSuccess: (updated) => {
      setError(null);
      queryClient.setQueryData(workItemQuery(workItemKey).queryKey, updated);
      return queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (failure) =>
      setError(failure instanceof RefusalError ? refusalMessage(failure.refusal) : "The Story Points could not be saved."),
  });

  return (
    <section aria-labelledby="readiness-heading" className="space-y-2 text-sm">
      <h2 id="readiness-heading" className="font-semibold">
        Estimate and readiness
      </h2>
      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}
      {canSet ? (
        <label className="flex max-w-xs flex-col gap-1">
          <span className="font-medium">Story Points</span>
          <Select
            value={storyPoints === null ? "" : String(storyPoints)}
            disabled={save.isPending}
            onChange={(event) => save.mutate(Number(event.target.value) as StoryPoints)}
          >
            {storyPoints === null && (
              <option value="" disabled>
                Not estimated
              </option>
            )}
            {scale.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </label>
      ) : (
        <p>Story Points: {storyPoints === null ? "Not estimated" : storyPoints}</p>
      )}
      {missing.length === 0 ? (
        <Badge>Ready</Badge>
      ) : (
        <p>
          <Badge variant="outline">Not Ready</Badge> Needs {missing.map((piece) => missingLabels[piece]).join(", ")}.
        </p>
      )}
    </section>
  );
}
