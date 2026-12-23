import { apiContract, type Bug, type BugContent } from "@nak/shared";
import { callApi } from "@/lib/api";
import { useContentEdit } from "@/lib/use-content-edit";
import { ActivityTabs } from "@/pages/ActivityTabs";
import { BugForm, priorityLabels } from "@/pages/BugForm";
import { DetailsColumn, Property } from "@/pages/DetailsColumn";
import { WorkItemLayout } from "@/pages/WorkItemLayout";

export function BugPage({ workItemKey, bug }: { workItemKey: string; bug: Bug }) {
  const edit = useContentEdit<BugContent>({
    workItemKey,
    save: (content) => callApi(apiContract.editBug, { id: workItemKey, body: { ...content, version: bug.version } }),
    failure: "The Bug could not be saved.",
    alsoRefresh: ["projects"],
  });

  return (
    <WorkItemLayout
      item={bug}
      edit={edit}
      reading={
        <div className="space-y-4">
          <section className="space-y-1">
            <h2 className="font-semibold">Description</h2>
            <p className="whitespace-pre-wrap">{bug.description || "No description yet."}</p>
          </section>
          <section className="space-y-1">
            <h2 className="font-semibold">Steps to reproduce</h2>
            <p className="whitespace-pre-wrap">{bug.stepsToReproduce || "No steps to reproduce yet."}</p>
          </section>
        </div>
      }
      form={(cancel) => <BugForm key={bug.version} initial={bug} canSetPriority={bug.canSetPriority} submitLabel="Save changes" pending={edit.pending} onSubmit={edit.save} onCancel={cancel} />}
      details={
        <DetailsColumn item={bug}>
          <Property label="Priority">{bug.priority ? priorityLabels[bug.priority] : "Not set"}</Property>
        </DetailsColumn>
      }
    >
      <ActivityTabs workItemKey={workItemKey} history={bug.history} itemName="Bug" />
    </WorkItemLayout>
  );
}
