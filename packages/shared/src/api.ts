import { z } from "zod";

export const AppConfigSchema = z.object({
  appName: z.string(),
});

export const PersonSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  email: z.string(),
  isAdministrator: z.boolean(),
});
export type Person = z.infer<typeof PersonSchema>;

export const PersonStatusSchema = z.enum(["active", "invited", "invitation_cancelled", "deactivated"]);
export type PersonStatus = z.infer<typeof PersonStatusSchema>;

export const PersonListItemSchema = PersonSchema.extend({
  status: PersonStatusSchema,
  invitationId: z.number().int().nullable(),
});
export type PersonListItem = z.infer<typeof PersonListItemSchema>;

export const MeSchema = z.object({ person: PersonSchema });

export const PeopleSchema = z.object({ people: z.array(PersonListItemSchema) });

export const InvitePersonBodySchema = z.object({ email: z.email() });
export const SetAdministratorBodySchema = z.object({ isAdministrator: z.boolean() });
export const NothingSchema = z.object({});

export const MembershipRoleSchema = z.enum(["product_owner", "scrum_master", "team_member"]);
export type MembershipRole = z.infer<typeof MembershipRoleSchema>;

export const ProjectMemberSchema = z.object({
  personId: z.number().int(),
  name: z.string(),
  email: z.string(),
  role: MembershipRoleSchema,
});
export type ProjectMember = z.infer<typeof ProjectMemberSchema>;

export const ProjectSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  key: z.string(),
  sprintLengthDays: z.number().int(),
  myRole: MembershipRoleSchema.nullable(),
  members: z.array(ProjectMemberSchema),
});
export type Project = z.infer<typeof ProjectSchema>;

export const DirectorySchema = z.object({
  people: z.array(PersonSchema.pick({ id: true, name: true, email: true })),
});

export const ProjectsSchema = z.object({ projects: z.array(ProjectSchema) });

export const CreateProjectBodySchema = z.object({
  name: z.string().trim().min(1).max(100),
  key: z.string().regex(/^[A-Z][A-Z0-9]{1,9}$/),
  sprintLengthDays: z.number().int().min(1).max(28).optional(),
  productOwnerId: z.number().int(),
  scrumMasterId: z.number().int(),
});
export const PersonIdBodySchema = z.object({ personId: z.number().int() });

export const StoryContentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(10000),
  acceptanceCriteria: z.array(z.string().trim().min(1).max(1000)).max(50),
});
export type StoryContent = z.infer<typeof StoryContentSchema>;

export const EditStoryBodySchema = StoryContentSchema.extend({ version: z.number().int().min(1) });
export type EditStoryInput = z.infer<typeof EditStoryBodySchema>;

export const HistoryKindSchema = z.enum([
  "created",
  "title_changed",
  "description_changed",
  "acceptance_criteria_changed",
]);
export type HistoryKind = z.infer<typeof HistoryKindSchema>;

export const HistoryEntrySchema = z.object({
  id: z.number().int(),
  kind: HistoryKindSchema,
  actor: z.object({ id: z.number().int(), name: z.string() }),
  occurredAt: z.iso.datetime(),
  oldValue: z.unknown(),
  newValue: z.unknown(),
});
export type HistoryEntry = z.infer<typeof HistoryEntrySchema>;

export const WorkItemStatusSchema = z.enum(["to_do", "in_progress", "in_review", "done"]);
export type WorkItemStatus = z.infer<typeof WorkItemStatusSchema>;

export const TaskSummarySchema = z.object({
  key: z.string(),
  title: z.string(),
  status: WorkItemStatusSchema,
});
export type TaskSummary = z.infer<typeof TaskSummarySchema>;

export const StorySchema = StoryContentSchema.extend({
  type: z.literal("story"),
  key: z.string(),
  status: WorkItemStatusSchema,
  version: z.number().int(),
  canEdit: z.boolean(),
  canAddTask: z.boolean(),
  tasks: z.array(TaskSummarySchema),
  history: z.array(HistoryEntrySchema),
});
export type Story = z.infer<typeof StorySchema>;

export const TaskContentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(10000),
});
export type TaskContent = z.infer<typeof TaskContentSchema>;

export const EditTaskBodySchema = TaskContentSchema.extend({ version: z.number().int().min(1) });
export type EditTaskInput = z.infer<typeof EditTaskBodySchema>;

export const TaskSchema = TaskContentSchema.extend({
  type: z.literal("task"),
  key: z.string(),
  status: WorkItemStatusSchema,
  story: z.object({ key: z.string(), title: z.string() }),
  version: z.number().int(),
  canEdit: z.boolean(),
  history: z.array(HistoryEntrySchema),
});
export type Task = z.infer<typeof TaskSchema>;

export const WorkItemSchema = z.discriminatedUnion("type", [StorySchema, TaskSchema]);
export type WorkItem = z.infer<typeof WorkItemSchema>;

export const BacklogSchema = z.object({
  canWrite: z.boolean(),
  stories: z.array(z.object({ key: z.string(), title: z.string() })),
});
export type Backlog = z.infer<typeof BacklogSchema>;

export const CommentInputSchema = z.object({
  body: z.string().max(5000),
  mentionIds: z.array(z.number().int()).max(50),
});
export type CommentInput = z.infer<typeof CommentInputSchema>;

export const PersonRefSchema = z.object({ id: z.number().int(), name: z.string() });
export type PersonRef = z.infer<typeof PersonRefSchema>;

export const CommentSchema = z.object({
  id: z.number().int(),
  body: z.string(),
  author: PersonRefSchema,
  createdAt: z.iso.datetime(),
  editedAt: z.iso.datetime().nullable(),
  mentions: z.array(PersonRefSchema),
  canEdit: z.boolean(),
});
export type Comment = z.infer<typeof CommentSchema>;

export const CommentsSchema = z.object({
  canComment: z.boolean(),
  mentionable: z.array(PersonRefSchema),
  comments: z.array(CommentSchema),
});
export type Comments = z.infer<typeof CommentsSchema>;

export const TestSignInRequestSchema = z.object({
  email: z.email(),
  name: z.string(),
});

export type ApiRoute = {
  method: "GET" | "POST";
  path: string;
  body?: z.ZodType;
  response: z.ZodType;
};

const get = <R extends z.ZodType>(path: string, response: R) => ({ method: "GET", path, response }) as const;
const post = <B extends z.ZodType, R extends z.ZodType>(path: string, body: B, response: R) =>
  ({ method: "POST", path, body, response }) as const;

export const apiContract = {
  config: get("/api/config", AppConfigSchema),
  me: get("/api/me", MeSchema),
  listPeople: get("/api/people", PeopleSchema),
  invitePerson: post("/api/people/invitations", InvitePersonBodySchema, PersonListItemSchema),
  cancelInvitation: post("/api/people/invitations/:id/cancel", NothingSchema, NothingSchema),
  setAdministrator: post("/api/people/:id/administrator", SetAdministratorBodySchema, PersonListItemSchema),
  deactivatePerson: post("/api/people/:id/deactivate", NothingSchema, PersonListItemSchema),
  reactivatePerson: post("/api/people/:id/reactivate", NothingSchema, PersonListItemSchema),
  listDirectory: get("/api/directory", DirectorySchema),
  listProjects: get("/api/projects", ProjectsSchema),
  createProject: post("/api/projects", CreateProjectBodySchema, ProjectSchema),
  showProject: get("/api/projects/:id", ProjectSchema),
  replaceProductOwner: post("/api/projects/:id/product-owner", PersonIdBodySchema, ProjectSchema),
  replaceScrumMaster: post("/api/projects/:id/scrum-master", PersonIdBodySchema, ProjectSchema),
  addTeamMember: post("/api/projects/:id/members", PersonIdBodySchema, ProjectSchema),
  removeTeamMember: post("/api/projects/:id/members/remove", PersonIdBodySchema, ProjectSchema),
  showBacklog: get("/api/projects/:id/backlog", BacklogSchema),
  createStory: post("/api/projects/:id/stories", StoryContentSchema, StorySchema),
  showComments: get("/api/work-items/:id/comments", CommentsSchema),
  addComment: post("/api/work-items/:id/comments", CommentInputSchema, CommentSchema),
  editComment: post("/api/comments/:id/edit", CommentInputSchema, CommentSchema),
  showWorkItem: get("/api/work-items/:id", WorkItemSchema),
  editStory: post("/api/work-items/:id/edit", EditStoryBodySchema, StorySchema),
  createTask: post("/api/work-items/:id/tasks", TaskContentSchema, TaskSchema),
  editTask: post("/api/work-items/:id/edit-task", EditTaskBodySchema, TaskSchema),
} as const;

export type ApiResponse<R extends ApiRoute> = z.infer<R["response"]>;
export type ApiBody<R extends ApiRoute> = R extends { body: infer B extends z.ZodType } ? z.infer<B> : undefined;

export function pathFor(route: ApiRoute, id?: number | string): string {
  return id === undefined ? route.path : route.path.replace(":id", encodeURIComponent(String(id)));
}

export function parseResponse<R extends ApiRoute>(route: R, data: unknown): ApiResponse<R> {
  // ? zod cannot tie the schema's output to the generic R, so the cast restates what parse guarantees.
  return route.response.parse(data) as ApiResponse<R>;
}
