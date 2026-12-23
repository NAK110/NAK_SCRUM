import { useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

type SprintSheetProps = {
  title: string;
  trigger: ReactNode;
  triggerProps?: ComponentProps<typeof Button>;
  children: (close: () => void) => ReactNode;
};

export function SprintSheet({ title, trigger, triggerProps, children }: SprintSheetProps) {
  const [open, setOpen] = useState(false);

  return (
    // * A click outside does not close the panel, because that would throw away a half-filled form.
    <Sheet open={open} onOpenChange={setOpen} disablePointerDismissal>
      <SheetTrigger render={<Button {...triggerProps} />}>{trigger}</SheetTrigger>
      <SheetContent className="overflow-y-auto wrap-anywhere">
        <SheetHeader className="pr-12">
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <div className="px-4 pb-4">{children(() => setOpen(false))}</div>
      </SheetContent>
    </Sheet>
  );
}
