import type { HistoryEntry } from "@nak/shared";
import { CommentsSection } from "@/pages/CommentsSection";
import { HistorySection } from "@/pages/HistorySection";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const tab = "flex-none px-3 data-active:text-primary data-active:after:bg-primary";

export function ActivityTabs({ workItemKey, history, itemName }: { workItemKey: string; history: HistoryEntry[]; itemName: "Story" | "Task" | "Epic" | "Bug" }) {
  return (
    <Tabs defaultValue="comments" className="gap-3">
      <TabsList variant="line" className="w-full justify-start border-b">
        <TabsTrigger value="comments" className={tab}>
          Comments
        </TabsTrigger>
        <TabsTrigger value="history" className={tab}>
          History
        </TabsTrigger>
      </TabsList>
      {/* * Kept mounted, so that a half-written comment survives a look at the History. */}
      <TabsContent value="comments" keepMounted>
        <CommentsSection workItemKey={workItemKey} />
      </TabsContent>
      <TabsContent value="history">
        <HistorySection history={history} itemName={itemName} />
      </TabsContent>
    </Tabs>
  );
}
