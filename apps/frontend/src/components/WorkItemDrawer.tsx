import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { WorkItemPage } from "@/pages/WorkItemPage";

// * The slide comes from `.drawer` in index.css, so the Sheet's own shorter slide and fade are switched off here.
const motion =
  "drawer data-starting-style:opacity-100 data-ending-style:opacity-100 data-[side=right]:data-starting-style:translate-x-0 data-[side=right]:data-ending-style:translate-x-0";

export function WorkItemDrawer({ workItemKey, onClose }: { workItemKey: string | null; onClose: () => void }) {
  return (
    // * A click outside does not close the drawer, because that would throw away a half-written edit or comment.
    <Sheet open={workItemKey !== null} onOpenChange={(open) => !open && onClose()} disablePointerDismissal>
      <SheetContent showCloseButton={false} className={`${motion} block overflow-auto bg-background text-base text-foreground data-[side=right]:w-[60rem] data-[side=right]:max-w-full data-[side=right]:sm:max-w-full`}>
        <SheetTitle className="sr-only">{workItemKey}</SheetTitle>
        <div className="sticky top-0 z-10 flex justify-end border-b bg-background px-6 py-2">
          <SheetClose render={<Button variant="outline" />}>Close</SheetClose>
        </div>
        {workItemKey && <WorkItemPage key={workItemKey} workItemKey={workItemKey} />}
      </SheetContent>
    </Sheet>
  );
}
