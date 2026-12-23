import { Avatar } from "@/components/Avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Header, Shell, mount } from "../shell";

const members = [
  ["Chan Vanna", "Product Owner"],
  ["Sok Dara", "Scrum Master"],
  ["Kim Sophea", "Team Member"],
  ["Ly Rithy", "Team Member"],
  ["Heng Bopha", "Team Member"],
] as const;

mount(
  <Shell active="Members">
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <Header crumb="NAK NAK Website" title="Members">
        <Sheet>
          <SheetTrigger render={<Button variant="outline" />}>Replace a role</SheetTrigger>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Replace a role</SheetTitle>
              <p className="text-muted-foreground">The person who is replaced becomes a Team Member.</p>
            </SheetHeader>
            <div className="flex flex-col gap-3 px-4">
              <Select aria-label="New Product Owner"><option>New Product Owner</option></Select>
              <Button variant="outline">Replace Product Owner</Button>
              <Select aria-label="New Scrum Master"><option>New Scrum Master</option></Select>
              <Button variant="outline">Replace Scrum Master</Button>
            </div>
          </SheetContent>
        </Sheet>
      </Header>
      <p className="text-muted-foreground">Sprints last 14 days. You are the Scrum Master.</p>
      <Card className="gap-0 py-0">
        <ul className="divide-y">
          {members.map(([name, role]) => (
            <li key={name} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Avatar name={name} className="size-9 text-xs" />
              <span className="min-w-40 flex-1 wrap-anywhere">
                <span className="block font-medium">{name}</span>
                <span className="block text-muted-foreground">{name.toLowerCase().replace(" ", ".")}@company.com</span>
              </span>
              <Badge variant={role === "Team Member" ? "secondary" : "default"}>{role}</Badge>
              <span className="w-20 text-right">{role === "Team Member" && <Button variant="ghost" size="sm">Remove</Button>}</span>
            </li>
          ))}
        </ul>
        <form className="flex flex-wrap gap-2 border-t bg-muted/50 p-4" onSubmit={(event) => event.preventDefault()}>
          <Select aria-label="Add a Team Member" className="min-w-0 flex-1"><option>Add a Team Member</option></Select>
          <Button type="submit" size="lg">Add</Button>
        </form>
      </Card>
    </div>
  </Shell>,
);
