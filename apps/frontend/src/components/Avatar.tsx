import { cn } from "@/lib/utils";

export function Avatar({ name, className }: { name: string | null; className?: string }) {
  const initials = name
    ?.split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[0.625rem] font-semibold",
        name ? "bg-primary/10 text-primary dark:bg-primary/30 dark:text-primary-foreground" : "border border-dashed text-muted-foreground",
        className,
      )}
    >
      {initials ?? "?"}
    </span>
  );
}
