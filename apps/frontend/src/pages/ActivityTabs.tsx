import { Tabs } from "@base-ui/react/tabs";
import type { HistoryEntry } from "@nak/shared";
import { CommentsSection } from "@/pages/CommentsSection";
import { HistorySection } from "@/pages/HistorySection";

const tab = "border-b-2 border-transparent px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-active:border-primary data-active:text-primary";

export function ActivityTabs({ workItemKey, history, itemName }: { workItemKey: string; history: HistoryEntry[]; itemName: "Story" | "Task" | "Epic" | "Bug" }) {
  return (
    <Tabs.Root defaultValue="comments" className="space-y-3">
      <Tabs.List className="flex gap-1 border-b">
        <Tabs.Tab value="comments" className={tab}>
          Comments
        </Tabs.Tab>
        <Tabs.Tab value="history" className={tab}>
          History
        </Tabs.Tab>
      </Tabs.List>
      {/* * Kept mounted, so that a half-written comment survives a look at the History. */}
      <Tabs.Panel value="comments" keepMounted>
        <CommentsSection workItemKey={workItemKey} />
      </Tabs.Panel>
      <Tabs.Panel value="history">
        <HistorySection history={history} itemName={itemName} />
      </Tabs.Panel>
    </Tabs.Root>
  );
}
