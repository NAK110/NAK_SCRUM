import { cn } from "@/lib/utils";

export const Refusal = ({ children, className }: { children: string | null | undefined; className?: string }) =>
  children && (
    <p role="alert" className={cn("rounded-md border border-red-300 bg-red-50 p-3 text-red-900", className)}>
      {children}
    </p>
  );
