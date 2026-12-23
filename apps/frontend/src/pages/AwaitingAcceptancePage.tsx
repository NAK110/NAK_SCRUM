import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { TypeIcon } from "@/components/TypeIcon";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { WorkItemDrawer } from "@/components/WorkItemDrawer";
import { awaitingAcceptanceQuery } from "@/lib/api";
import { pointsLabel } from "@/lib/labels";
import { failureMessage } from "@/lib/refusal-messages";

export function AwaitingAcceptancePage() {
  const queryClient = useQueryClient();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const { data, error: loadError } = useQuery({ ...awaitingAcceptanceQuery, retry: false });

  if (loadError) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 p-6">
        <PageHeader title="Waiting for Acceptance" />
        <p role="alert">{failureMessage(loadError, "The list could not be loaded.")}</p>
      </div>
    );
  }
  if (!data) return null;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <PageHeader title="Waiting for Acceptance" />

      {data.items.length === 0 ? (
        <p className="text-sm">No Story or Bug is waiting in In Review in a Project where you are the Product Owner.</p>
      ) : (
        <>
          <p className="text-muted-foreground">{data.items.length === 1 ? "1 item is" : `${data.items.length} items are`} waiting for your decision.</p>
          <ul className="space-y-3">
            {data.items.map((item) => (
              <li key={item.key}>
                <Card size="sm" className="flex-row flex-wrap items-center gap-4 px-4">
                  <TypeIcon type={item.type} />
                  <div className="min-w-48 flex-1 wrap-anywhere">
                    <p>
                      <Link to="/work-items/$key" params={{ key: item.key }} className="mr-2 text-muted-foreground hover:underline">
                        {item.key}
                      </Link>
                      <span className="font-medium">{item.title}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.project.name} · {item.sprint.name}
                    </p>
                  </div>
                  <span className="flex min-w-0 items-center gap-2 wrap-anywhere">
                    <Avatar name={item.assignee?.name ?? null} />
                    {item.assignee?.name ?? "Not assigned"}
                  </span>
                  <span className="w-16 text-muted-foreground">{item.storyPoints === null ? "No points" : pointsLabel(item.storyPoints)}</span>
                  <Button aria-label={`Review ${item.key}`} onClick={() => setOpenKey(item.key)}>
                    Review
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
      <WorkItemDrawer
        workItemKey={openKey}
        onClose={() => {
          setOpenKey(null);
          void queryClient.invalidateQueries({ queryKey: awaitingAcceptanceQuery.queryKey });
        }}
      />
    </div>
  );
}
