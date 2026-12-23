import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiContract, type PersonListItem, type PersonStatus } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Copy, Ellipsis } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { callApi, configQuery, peopleQuery, RefusalError } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";

const statusLabels: Record<PersonStatus, string> = {
  active: "Active",
  invited: "Invited",
  invitation_cancelled: "Invitation cancelled",
  deactivated: "Deactivated",
};

function errorText(error: unknown, fallback: string): string {
  if (error instanceof RefusalError) {
    return error.refusal === "PersonDeactivated"
      ? "That person is deactivated. Reactivate them instead."
      : refusalMessage(error.refusal);
  }
  return fallback;
}

export function PeoplePage({ currentPersonId }: { currentPersonId: number }) {
  const queryClient = useQueryClient();
  const { data: config } = useQuery(configQuery);
  const { data } = useQuery(peopleQuery);
  const [email, setEmail] = useState("");
  // * `at` is the id of the row whose action was refused, so the reason shows there.
  const [error, setError] = useState<{ at: "invite" | number; message: string } | null>(null);
  const [copyResult, setCopyResult] = useState("");

  const refresh = () => queryClient.invalidateQueries({ queryKey: peopleQuery.queryKey });
  const run = useMutation({
    mutationFn: ({ action }: { at: "invite" | number; action: () => Promise<unknown> }) => action(),
    onSuccess: () => {
      setError(null);
      return refresh();
    },
    onError: (failure, { at }) => setError({ at, message: errorText(failure, "Something went wrong. Try again.") }),
  });

  const invite = (at: "invite" | number, address: string, onInvited?: () => void) =>
    run.mutate({ at, action: () => callApi(apiContract.invitePerson, { body: { email: address } }) }, { onSuccess: onInvited });

  const alertAt = (at: "invite" | number) =>
    error?.at === at && (
      <p role="alert" className="w-full rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
        {error.message}
      </p>
    );

  function submit(event: FormEvent) {
    event.preventDefault();
    invite("invite", email, () => setEmail(""));
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopyResult("Link copied.");
    } catch {
      setCopyResult("The link couldn't be copied. Select it and copy it yourself.");
    }
  }

  function actionsFor(person: PersonListItem): { label: string; run: () => void }[] {
    const id = person.id;
    switch (person.status) {
      case "invited":
        return [{ label: "Cancel invitation", run: () => run.mutate({ at: id, action: () => callApi(apiContract.cancelInvitation, { id: person.invitationId! }) }) }];
      case "invitation_cancelled":
        return [{ label: "Invite again", run: () => invite(id, person.email) }];
      case "deactivated":
        return [{ label: "Reactivate", run: () => run.mutate({ at: id, action: () => callApi(apiContract.reactivatePerson, { id }) }) }];
      case "active":
        return [
          {
            label: person.isAdministrator ? "Remove Administrator" : "Make Administrator",
            run: () =>
              run.mutate({
                at: id,
                action: () => callApi(apiContract.setAdministrator, { id, body: { isAdministrator: !person.isAdministrator } }),
              }),
          },
          {
            label: id === currentPersonId ? "Deactivate myself" : "Deactivate",
            run: () => run.mutate({ at: id, action: () => callApi(apiContract.deactivatePerson, { id }) }),
          },
        ];
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <PageHeader title="People" />

      <Card className="px-4">
        <form aria-label="Invite a person" onSubmit={submit} className="flex flex-wrap gap-2">
          <Input
            type="email"
            required
            aria-label="Email address"
            placeholder="name@company.com"
            className="h-9 min-w-48 flex-1"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Button type="submit" size="lg">
            Invite
          </Button>
          {alertAt("invite")}
        </form>
        <p className="text-muted-foreground wrap-anywhere">
          {config?.appName} sends no email. After you invite someone, send them this link yourself:{" "}
          <span className="font-medium text-foreground">{window.location.origin}</span>. They must sign in with the
          Google account that has the invited email address.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={copyLink}>
            <Copy />
            Copy link
          </Button>
          <span role="status" className="text-muted-foreground">
            {copyResult}
          </span>
        </div>
      </Card>

      <Card className="gap-0 py-0">
        <ul aria-label="People" className="divide-y">
          {data?.people.map((person) => (
            <li key={person.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Avatar name={person.name} className="size-9 text-xs" />
              <span className="min-w-40 flex-1 wrap-anywhere">
                <span className="block font-medium">
                  {person.name}
                  {person.id === currentPersonId && " (you)"}{" "}
                  {person.isAdministrator && <Badge variant="secondary">Administrator</Badge>}
                </span>
                {/* * An invited person's name is their email address until they first sign in. */}
                {person.name !== person.email && <span className="block text-muted-foreground">{person.email}</span>}
              </span>
              <Badge variant={person.status === "active" ? "outline" : "secondary"}>{statusLabels[person.status]}</Badge>
              <DropdownMenu>
                <DropdownMenuTrigger aria-label={`Actions for ${person.name}`} render={<Button variant="ghost" size="icon" />}>
                  <Ellipsis />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {actionsFor(person).map((action) => (
                    <DropdownMenuItem key={action.label} onClick={action.run}>
                      {action.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              {alertAt(person.id)}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
