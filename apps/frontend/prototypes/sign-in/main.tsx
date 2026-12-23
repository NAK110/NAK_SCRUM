import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { mount } from "../shell";

mount(
  <main className="flex min-h-dvh items-center justify-center p-6 text-sm">
    <Card className="w-full max-w-sm gap-6 p-8 text-center">
      <div className="space-y-2">
        <span aria-hidden="true" className="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary text-lg font-semibold text-primary-foreground">N</span>
        <h1 className="text-2xl font-semibold tracking-tight">NAK Scrum</h1>
        <p className="text-muted-foreground">Sign in with the Google account you were invited with.</p>
      </div>
      <Button size="lg">Sign in with Google</Button>
      <section className="flex flex-col gap-2 border-t pt-4">
        <h2 className="text-xs font-medium text-muted-foreground">Development sign-in</h2>
        {["Sok Dara, Scrum Master", "Chan Vanna, Product Owner", "Ly Rithy, Team Member"].map((user) => (
          <Button key={user} variant="outline">{user}</Button>
        ))}
      </section>
    </Card>
  </main>,
);
