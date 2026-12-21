import { Link } from "@tanstack/react-router";

export function BackToHome() {
  return (
    <Link to="/" className="text-sm underline">
      Back to home
    </Link>
  );
}
