import type { Bug, Story, Task } from "@nak/shared";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { AcceptanceSection } from "@/pages/AcceptanceSection";
import { AssignmentSection } from "@/pages/AssignmentSection";
import { BlockedSection } from "@/pages/BlockedSection";
import { StoryPointsSection } from "@/pages/StoryPointsSection";
import { StatusMark } from "@/components/StatusMark";

export function Property({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

export function DetailsColumn({ item, children }: { item: Story | Bug | Task; children?: ReactNode }) {
  const blocked = (
    <BlockedSection workItemKey={item.key} projectId={item.projectId} blockedReason={item.blockedReason} canSetBlocked={item.canSetBlocked} />
  );

  return (
    <>
      {item.blockedReason !== null && blocked}
      <Card className="px-4">
        <dl className="space-y-3">
          <Property label="Status">
            <StatusMark status={item.status} />
          </Property>
          {item.type !== "task" && <AcceptanceSection item={item} />}
          <AssignmentSection
            workItemKey={item.key}
            projectId={item.projectId}
            assignee={item.assignee}
            timeline={item.timeline}
            sprint={item.sprint}
            canAssign={item.canAssign}
          />
          <Property label="Sprint">{item.sprint ? item.sprint.name : "Not in a Sprint"}</Property>
          {item.type !== "task" && (
            <StoryPointsSection workItemKey={item.key} storyPoints={item.storyPoints} missing={item.missing} canSet={item.canSetStoryPoints} />
          )}
          {children}
        </dl>
      </Card>
      {item.blockedReason === null && blocked}
    </>
  );
}
