import { Copy, MoreHorizontal } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Header, Shell, mount } from "../shell";

const people = [
  { name: "Sok Dara", status: "Active", admin: true, actions: ["Remove Administrator", "Deactivate myself"] },
  { name: "Chan Vanna", status: "Active", admin: false, actions: ["Make Administrator", "Deactivate"] },
  { name: "Nhem Sothea", status: "Invited", admin: false, actions: ["Cancel invitation"] },
  { name: "Prak Vichea", status: "Invitation cancelled", admin: false, actions: ["Invite again"] },
  { name: "Meas Piseth", status: "Deactivated", admin: false, actions: ["Reactivate"] },
];

mount(
  <Shell active="People">
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <Header title="People" />
      <Card className="px-4">
        <form className="flex flex-wrap gap-2" onSubmit={(event) => event.preventDefault()}>
          <Input type="email" aria-label="Email address" placeholder="name@company.com" className="h-9 min-w-48 flex-1" />
          <Button type="submit" size="lg">Invite</Button>
        </form>
        <p className="flex flex-wrap items-center gap-2 text-muted-foreground wrap-anywhere">
          NAK Scrum sends no email. Send the person this link yourself:
          <span className="font-medium text-foreground">{window.location.origin}</span>
          <Button variant="outline" size="xs"><Copy />Copy link</Button>
        </p>
      </Card>
      <Card className="gap-0 py-0">
        <ul className="divide-y">
          {people.map((person) => (
            <li key={person.name} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Avatar name={person.name} className="size-9 text-xs" />
              <span className="min-w-40 flex-1 wrap-anywhere">
                <span className="block font-medium">
                  {person.name} {person.admin && <Badge variant="secondary">Administrator</Badge>}
                </span>
                <span className="block text-muted-foreground">{person.name.toLowerCase().replace(" ", ".")}@company.com</span>
              </span>
              <Badge variant={person.status === "Active" ? "outline" : "secondary"}>{person.status}</Badge>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={`Actions for ${person.name}`} />}>
                  <MoreHorizontal />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {person.actions.map((action) => (
                    <DropdownMenuItem key={action}>{action}</DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  </Shell>,
);
