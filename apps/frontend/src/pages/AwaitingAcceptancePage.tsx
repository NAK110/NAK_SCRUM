import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { awaitingAcceptanceQuery, RefusalError } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { BackToHome } from "@/pages/BackToHome";

export function AwaitingAcceptancePage() {
  const { data, error: loadError } = useQuery({ ...awaitingAcceptanceQuery, retry: false });

  if (loadError) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-6">
        <BackToHome />
        <p role="alert">{loadError instanceof RefusalError ? refusalMessage(loadError.refusal) : "The list could not be loaded."}</p>
      </div>
    );
  }
  if (!data) return null;

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Waiting for Acceptance</h1>
        <BackToHome />
      </header>

      {data.items.length === 0 ? (
        <p className="text-sm">No Story or Bug is waiting in In Review in a Project where you are the Product Owner.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead>Project</TableHead>
              <TableHead>Sprint</TableHead>
              <TableHead>Assignee</TableHead>
              <TableHead>Story Points</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((item) => (
              <TableRow key={item.key}>
                <TableCell className="space-y-1 whitespace-normal">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{item.type === "story" ? "Story" : "Bug"}</Badge>
                    <Link to="/work-items/$key" params={{ key: item.key }} className="underline">
                      {item.key}
                    </Link>
                  </div>
                  <p>{item.title}</p>
                </TableCell>
                <TableCell>{item.project.name}</TableCell>
                <TableCell>{item.sprint.name}</TableCell>
                <TableCell>{item.assignee?.name ?? "Nobody"}</TableCell>
                <TableCell>{item.storyPoints ?? "None"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
