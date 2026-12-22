import { Dialog } from "@base-ui/react/dialog";
import { Button } from "@/components/ui/button";
import { InDrawer } from "@/pages/BackToHome";
import { WorkItemPage } from "@/pages/WorkItemPage";

export function WorkItemDrawer({ workItemKey, onClose }: { workItemKey: string | null; onClose: () => void }) {
  return (
    // * A click outside does not close the drawer, because that would throw away a half-written edit or comment.
    <Dialog.Root open={workItemKey !== null} onOpenChange={(open) => !open && onClose()} disablePointerDismissal>
      <Dialog.Portal>
        <Dialog.Backdrop className="drawer-backdrop fixed inset-0 bg-black/20" />
        <Dialog.Popup className="drawer fixed inset-y-0 right-0 w-[60rem] max-w-full overflow-auto bg-background shadow-xl">
          <Dialog.Title className="sr-only">{workItemKey}</Dialog.Title>
          <div className="sticky top-0 z-10 flex justify-end border-b bg-background px-6 py-2">
            <Dialog.Close render={<Button variant="outline" />}>Close</Dialog.Close>
          </div>
          <InDrawer value={true}>{workItemKey && <WorkItemPage key={workItemKey} workItemKey={workItemKey} />}</InDrawer>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
