import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type PersonListItem, type PersonStatus } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  const [error, setError] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: peopleQuery.queryKey });
  const run = useMutation({
    mutationFn: (action: () => Promise<unknown>) => action(),
    onSuccess: () => {
      setError(null);
      return refresh();
    },
    onError: (failure) => setError(errorText(failure, "Something went wrong. Try again.")),
  });

  const invite = (address: string, onInvited?: () => void) =>
    run.mutate(() => callApi(apiContract.invitePerson, { body: { email: address } }), {
      onSuccess: onInvited,
    });

  function submit(event: FormEvent) {
    event.preventDefault();
    invite(email, () => setEmail(""));
  }

  function actionsFor(person: PersonListItem) {
    const isSelf = person.id === currentPersonId;
    const id = person.id;
    return (
      <div className="flex flex-wrap justify-end gap-2">
        {person.status === "invited" && (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              run.mutate(() => callApi(apiContract.cancelInvitation, { id: person.invitationId! }))
            }
          >
            Cancel invitation
          </Button>
        )}
        {person.status === "invitation_cancelled" && (
          <Button size="sm" variant="outline" onClick={() => invite(person.email)}>
            Invite again
          </Button>
        )}
        {person.status === "active" && (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                run.mutate(() =>
                  callApi(apiContract.setAdministrator, {
                    id,
                    body: { isAdministrator: !person.isAdministrator },
                  }),
                )
              }
            >
              {person.isAdministrator ? "Remove Administrator" : "Make Administrator"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => run.mutate(() => callApi(apiContract.deactivatePerson, { id }))}
            >
              {isSelf ? "Deactivate myself" : "Deactivate"}
            </Button>
          </>
        )}
        {person.status === "deactivated" && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => run.mutate(() => callApi(apiContract.reactivatePerson, { id }))}
          >
            Reactivate
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">People</h1>
        <Link to="/" className="text-sm underline">
          Back to home
        </Link>
      </header>

      <p className="rounded-md border bg-muted p-3 text-sm">
        {config?.appName} sends no email. After you invite someone, send them this link yourself:{" "}
        <strong>{window.location.origin}</strong>. They must sign in with the Google account that
        has the invited email address.
      </p>

      <form onSubmit={submit} className="flex gap-2">
        <Input
          type="email"
          required
          aria-label="Email address"
          placeholder="name@company.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Button type="submit">Invite</Button>
      </form>

      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data?.people.map((person) => (
            <TableRow key={person.id}>
              <TableCell>
                {person.name}
                {person.id === currentPersonId && " (you)"}{" "}
                {person.isAdministrator && <Badge variant="secondary">Administrator</Badge>}
              </TableCell>
              <TableCell>{person.email}</TableCell>
              <TableCell>{statusLabels[person.status]}</TableCell>
              <TableCell>{actionsFor(person)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
