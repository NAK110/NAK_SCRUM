import { Avatar as AvatarRoot, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

const tones = [
  "bg-violet-100 text-violet-800",
  "bg-teal-100 text-teal-800",
  "bg-pink-100 text-pink-800",
  "bg-orange-100 text-orange-800",
  "bg-cyan-100 text-cyan-800",
  "bg-indigo-100 text-indigo-800",
];

// * Picked from the name, so one person keeps one colour on every page without storing it.
const toneOf = (name: string) => tones[[...name].reduce((sum, letter) => sum + letter.codePointAt(0)!, 0) % tones.length];

export function Avatar({ name, className }: { name: string | null; className?: string }) {
  const initials = name
    ?.split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  return (
    <AvatarRoot aria-hidden="true" className={cn("size-6 text-[0.625rem] after:hidden", className)}>
      <AvatarFallback className={cn("text-[length:inherit] font-semibold", name ? toneOf(name) : "border border-dashed bg-transparent")}>{initials ?? "?"}</AvatarFallback>
    </AvatarRoot>
  );
}
