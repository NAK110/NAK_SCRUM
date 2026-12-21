import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type MyWorkItem, type WorkItemStatus } from "@nak/shared";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { myWorkQuery, RefusalError } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { BackToHome } from "@/pages/BackToHome";
import { BlockedMark, OverdueMark } from "@/pages/WorkMarks";

const statusLabels: Record<WorkItemStatus, string> = {
  to_do: "To Do",
  in_progress: "In Progress",
  in_review: "In Review",
  done: "Done",
};

const typeLabels: Record<MyWorkItem["type"], string> = { story: "Story", bug: "Bug", task: "Task" };

export function MyWorkPage() {
  const { data, error: loadError } = useQuery({ ...myWorkQuery, retry: false });

  if (loadError) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-6">
        <BackToHome />
        <p role="alert">{loadError instanceof RefusalError ? refusalMessage(loadError.refusal) : "My Work could not be loaded."}</p>
      </div>
    );
  }
  if (!data) return null;

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">My Work</h1>
        <BackToHome />
      </header>

      {data.items.length === 0 ? (
        <p className="text-sm">Nothing is assigned to you in an active Sprint.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead>Project</TableHead>
              <TableHead>Sprint</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Due</TableHead>
              <TableHead>Flags</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((item) => (
              <TableRow key={item.key}>
                <TableCell className="space-y-1 whitespace-normal">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{typeLabels[item.type]}</Badge>
                    <Link to="/work-items/$key" params={{ key: item.key }} className="underline">
                      {item.key}
                    </Link>
                    {item.storyKey && <span className="text-muted-foreground">in {item.storyKey}</span>}
                  </div>
                  <p>{item.title}</p>
                </TableCell>
                <TableCell>{item.project.name}</TableCell>
                <TableCell>{item.sprint.name}</TableCell>
                <TableCell>{statusLabels[item.status]}</TableCell>
                <TableCell>{item.dueDate ?? "No due date"}</TableCell>
                <TableCell className="space-y-1 whitespace-normal">
                  {item.overdue && <OverdueMark />}
                  {item.blockedReason !== null && <BlockedMark reason={item.blockedReason} />}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
