import { Link } from "@tanstack/react-router";
import { createContext, use } from "react";

export const InDrawer = createContext(false);

export function BackToHome() {
  if (use(InDrawer)) return null;
  return (
    <Link to="/" className="text-sm underline">
      Back to home
    </Link>
  );
}
