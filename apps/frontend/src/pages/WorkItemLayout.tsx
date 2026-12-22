import type { ReactNode } from "react";
import { BackToHome } from "@/pages/BackToHome";

// * The columns follow the width of this container, not of the window, because the same view also sits in the Board's drawer.
export function WorkItemLayout({ heading, details, children }: { heading: string; details?: ReactNode; children: ReactNode }) {
  return (
    <div className="@container mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-balance wrap-anywhere">{heading}</h1>
        <BackToHome />
      </header>
      {details ? (
        <div className="grid grid-cols-1 items-start gap-6 wrap-anywhere @2xl:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="min-w-0 space-y-6">{children}</div>
          <aside aria-label="Details" className="space-y-5 rounded-xl border bg-card p-4">
            {details}
          </aside>
        </div>
      ) : (
        <div className="space-y-6 wrap-anywhere">{children}</div>
      )}
    </div>
  );
}
