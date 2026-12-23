import { z } from "zod";

export const AppConfigSchema = z.object({
  appName: z.string(),
  testSignIn: z.boolean(),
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

const TitleSchema = z.string().trim().min(1).max(200);
const DescriptionSchema = z.string().max(10000);

export const StoryContentSchema = z.object({
  title: TitleSchema,
  description: DescriptionSchema,
  acceptanceCriteria: z.array(z.string().trim().min(1).max(1000)).max(50),
  // * Left out means "no Epic" on a new Story and "unchanged" when editing. Null takes the Story out of its Epic.
  epicKey: z.string().nullable().optional(),
});
export type StoryContent = z.infer<typeof StoryContentSchema>;

export const EditStoryBodySchema = StoryContentSchema.extend({ version: z.number().int().min(1) });
export type EditStoryInput = z.infer<typeof EditStoryBodySchema>;

export const EpicContentSchema = z.object({ title: TitleSchema, description: DescriptionSchema });
export type EpicContent = z.infer<typeof EpicContentSchema>;

export const EditEpicBodySchema = EpicContentSchema.extend({ version: z.number().int().min(1) });
export type EditEpicInput = z.infer<typeof EditEpicBodySchema>;

export const BugPrioritySchema = z.enum(["critical", "high", "medium", "low"]);
export type BugPriority = z.infer<typeof BugPrioritySchema>;

export const BugContentSchema = z.object({
  title: TitleSchema,
  description: DescriptionSchema,
  stepsToReproduce: DescriptionSchema,
  // * Left out means "no Priority" on a new Bug and "unchanged" when editing.
  priority: BugPrioritySchema.nullable().optional(),
});
export type BugContent = z.infer<typeof BugContentSchema>;

export const StoryPointsSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(5), z.literal(8), z.literal(13)]);
export type StoryPoints = z.infer<typeof StoryPointsSchema>;

export const SetStoryPointsBodySchema = z.object({ storyPoints: StoryPointsSchema });

export const RankBacklogItemBodySchema = z.object({ afterKey: z.string().nullable() });

export const MissingPieceSchema = z.enum(["description", "acceptance_criteria", "steps_to_reproduce", "story_points"]);
export type MissingPiece = z.infer<typeof MissingPieceSchema>;

// * What a screen needs to explain a refusal. A refusal fills only the fields that apply to it, and later refusals add their own fields here.
export const AssignmentPieceSchema = z.enum(["assignee", "timeline"]);
export type AssignmentPiece = z.infer<typeof AssignmentPieceSchema>;

export const IncompleteItemSchema = z.object({
  key: z.string(),
  title: z.string(),
  missing: z.array(AssignmentPieceSchema),
});
export type IncompleteItem = z.infer<typeof IncompleteItemSchema>;

// * `incomplete` lists the items that stop a Sprint from starting. `conflicts` lists the keys of items whose Timeline a change would break.
export const RefusalDetailsSchema = z.object({
  missing: z.array(MissingPieceSchema).optional(),
  incomplete: z.array(IncompleteItemSchema).optional(),
  conflicts: z.array(z.string()).optional(),
  // * `openTasks` lists the Tasks that stop a Story from entering In Review.
  openTasks: z.array(z.object({ key: z.string(), title: z.string() })).optional(),
  // * `unplaced` lists the unfinished items that still need a destination before the Sprint can close.
  unplaced: z.array(z.object({ key: z.string(), title: z.string() })).optional(),
});
export type RefusalDetails = z.infer<typeof RefusalDetailsSchema>;

export const EditBugBodySchema = BugContentSchema.extend({ version: z.number().int().min(1) });
export type EditBugInput = z.infer<typeof EditBugBodySchema>;

export const HistoryKindSchema = z.enum([
  "created",
  "title_changed",
  "description_changed",
  "acceptance_criteria_changed",
  "epic_changed",
  "steps_to_reproduce_changed",
  "priority_changed",
  "story_points_changed",
  "assignee_changed",
  "timeline_changed",
  "scope_added",
  "scope_removed",
  "archived",
  "status_changed",
  "carried_over",
  "blocked",
  "unblocked",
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

export const PersonRefSchema = z.object({ id: z.number().int(), name: z.string() });
export type PersonRef = z.infer<typeof PersonRefSchema>;

// * A Timeline is two calendar dates in Phnom Penh time, written YYYY-MM-DD. It is set as a pair, so an item has both dates or neither.
export const TimelineSchema = z.object({ startDate: z.iso.date(), dueDate: z.iso.date() });
export type Timeline = z.infer<typeof TimelineSchema>;

export const AssignWorkItemBodySchema = z.object({ assigneeId: z.number().int() });

export const WorkItemStatusSchema = z.enum(["to_do", "in_progress", "in_review", "done"]);
export type WorkItemStatus = z.infer<typeof WorkItemStatusSchema>;

export const SprintReferenceSchema = z.object({ id: z.number().int(), name: z.string() });
export type SprintReference = z.infer<typeof SprintReferenceSchema>;

export const TaskSummarySchema = z.object({
  key: z.string(),
  title: z.string(),
  status: WorkItemStatusSchema,
  assignee: PersonRefSchema.nullable(),
  timeline: TimelineSchema.nullable(),
});
export type TaskSummary = z.infer<typeof TaskSummarySchema>;

export const WorkItemReferenceSchema = z.object({ key: z.string(), title: z.string() });
export type WorkItemReference = z.infer<typeof WorkItemReferenceSchema>;

// * An Archived item stays open by its link but can't be changed. canArchive says whether this person may archive it, not whether the rules allow it right now.
const ArchiveStateShape = { archived: z.boolean(), canArchive: z.boolean() };

// * canAssign says whether this person may set the Assignee and the Timeline, not whether the rules allow it right now.
const AssignmentShape = { assignee: PersonRefSchema.nullable(), timeline: TimelineSchema.nullable(), canAssign: z.boolean() };

// * Who accepted a Story or Bug and when. It is null until the Product Owner accepts. canAccept says whether this person may accept or send back the item right now.
export const AcceptanceSchema = z.object({ acceptedBy: PersonRefSchema, acceptedAt: z.iso.datetime() });
export type Acceptance = z.infer<typeof AcceptanceSchema>;

const AcceptanceShape = { acceptance: AcceptanceSchema.nullable(), canAccept: z.boolean() };
// * blockedReason is null unless the item is Blocked. canSetBlocked says whether this person may set or remove the mark, not whether the rules allow it right now.
const BlockedShape = { blockedReason: z.string().nullable(), canSetBlocked: z.boolean() };

export const MarkBlockedBodySchema = z.object({ reason: z.string() });
export type MarkBlockedInput = z.infer<typeof MarkBlockedBodySchema>;

export const StorySchema = StoryContentSchema.omit({ epicKey: true }).extend({
  ...ArchiveStateShape,
  ...AssignmentShape,
  ...AcceptanceShape,
  ...BlockedShape,
  type: z.literal("story"),
  key: z.string(),
  projectId: z.number().int(),
  epic: WorkItemReferenceSchema.nullable(),
  status: WorkItemStatusSchema,
  storyPoints: z.number().int().nullable(),
  sprint: SprintReferenceSchema.nullable(),
  missing: z.array(MissingPieceSchema),
  version: z.number().int(),
  canEdit: z.boolean(),
  canSetStoryPoints: z.boolean(),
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
  ...ArchiveStateShape,
  ...AssignmentShape,
  ...BlockedShape,
  type: z.literal("task"),
  key: z.string(),
  projectId: z.number().int(),
  status: WorkItemStatusSchema,
  story: z.object({ key: z.string(), title: z.string() }),
  // * A Task has no Sprint of its own. This is its Story's Sprint.
  sprint: SprintReferenceSchema.nullable(),
  version: z.number().int(),
  canEdit: z.boolean(),
  history: z.array(HistoryEntrySchema),
});
export type Task = z.infer<typeof TaskSchema>;

export const EpicSchema = EpicContentSchema.extend({
  ...ArchiveStateShape,
  type: z.literal("epic"),
  key: z.string(),
  projectId: z.number().int(),
  stories: z.array(WorkItemReferenceSchema),
  // * An Epic is Done when it has Stories and all of them are Done. It follows from its Stories, so adding a Story to a Done Epic makes it not Done.
  storiesDone: z.number().int(),
  done: z.boolean(),
  storyPoints: z.number().int(),
  version: z.number().int(),
  canEdit: z.boolean(),
  history: z.array(HistoryEntrySchema),
});
export type Epic = z.infer<typeof EpicSchema>;

export const BugSchema = BugContentSchema.omit({ priority: true }).extend({
  ...ArchiveStateShape,
  ...AssignmentShape,
  ...AcceptanceShape,
  ...BlockedShape,
  type: z.literal("bug"),
  key: z.string(),
  projectId: z.number().int(),
  status: WorkItemStatusSchema,
  priority: BugPrioritySchema.nullable(),
  storyPoints: z.number().int().nullable(),
  sprint: SprintReferenceSchema.nullable(),
  missing: z.array(MissingPieceSchema),
  version: z.number().int(),
  canEdit: z.boolean(),
  canSetPriority: z.boolean(),
  canSetStoryPoints: z.boolean(),
  history: z.array(HistoryEntrySchema),
});
export type Bug = z.infer<typeof BugSchema>;

export const WorkItemSchema = z.discriminatedUnion("type", [StorySchema, TaskSchema, EpicSchema, BugSchema]);
export type WorkItem = z.infer<typeof WorkItemSchema>;

export const BacklogSchema = z.object({
  canWrite: z.boolean(),
  canReportBug: z.boolean(),
  canRank: z.boolean(),
  items: z.array(
    WorkItemReferenceSchema.extend({
      type: z.enum(["story", "bug"]),
      storyPoints: z.number().int().nullable(),
      epicKey: z.string().nullable(),
      ready: z.boolean(),
      missing: z.array(MissingPieceSchema),
    }),
  ),
  epics: z.array(WorkItemReferenceSchema),
});
export type Backlog = z.infer<typeof BacklogSchema>;

export const BacklogFilterSchema = z.object({
  type: z.enum(["story", "bug"]).optional(),
  epic: z.string().optional(),
  ready: z.boolean().optional(),
  search: z.string().optional(),
});
export type BacklogFilter = z.infer<typeof BacklogFilterSchema>;

export const BacklogQuerySchema = z.object({
  type: BacklogFilterSchema.shape.type,
  search: z.string().trim().optional(),
  epic: z.string().optional(),
  ready: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
});

export const SprintStateSchema = z.enum(["planned", "active", "closed"]);
export type SprintState = z.infer<typeof SprintStateSchema>;

export const SprintContentSchema = z.object({
  name: z.string().trim().min(1).max(100),
  goal: z.string().trim().min(1).max(1000),
  // * A calendar date in Phnom Penh time, written YYYY-MM-DD.
  startDate: z.iso.date(),
});
export type SprintContent = z.infer<typeof SprintContentSchema>;

export const SprintItemSchema = z.object({
  key: z.string(),
  title: z.string(),
  type: z.enum(["story", "bug"]),
  status: WorkItemStatusSchema,
  storyPoints: z.number().int().nullable(),
  assignee: PersonRefSchema.nullable(),
  timeline: TimelineSchema.nullable(),
  tasks: z.array(TaskSummarySchema),
});
export type SprintItem = z.infer<typeof SprintItemSchema>;

// * Where an unfinished item went when its Sprint closed. A Done item has destination "none" and stays in the Sprint it was accepted in.
export const SprintDestinationSchema = z.enum(["none", "sprint", "backlog"]);
export type SprintDestinationKind = z.infer<typeof SprintDestinationSchema>;

// * One item as it was when its Sprint closed. `statusAtClose`, `storyPoints`, and `assignee` do not change when the item later moves on.
export const ClosedSprintItemSchema = z.object({
  key: z.string(),
  title: z.string(),
  type: z.enum(["story", "bug"]),
  statusAtClose: WorkItemStatusSchema,
  storyPoints: z.number().int().nullable(),
  assignee: PersonRefSchema.nullable(),
  destination: SprintDestinationSchema,
  destinationSprint: SprintReferenceSchema.nullable(),
});
export type ClosedSprintItem = z.infer<typeof ClosedSprintItemSchema>;

// * `acceptedStoryPoints` adds up the finished items only. An unfinished Story counts zero here and its full points count in the Sprint that accepts it.
export const SprintClosingSchema = z.object({
  closedAt: z.iso.datetime(),
  acceptedStoryPoints: z.number().int(),
  finished: z.array(ClosedSprintItemSchema),
  unfinished: z.array(ClosedSprintItemSchema),
});
export type SprintClosing = z.infer<typeof SprintClosingSchema>;

// * `sprintId` is the planned Sprint that takes the item, or null to send it to the top of the Backlog.
export const SprintDestinationChoiceSchema = z.object({ key: z.string(), sprintId: z.number().int().nullable() });
export type SprintDestinationChoice = z.infer<typeof SprintDestinationChoiceSchema>;

export const CloseSprintBodySchema = z.object({ destinations: z.array(SprintDestinationChoiceSchema).max(500) });
export type CloseSprintInput = z.infer<typeof CloseSprintBodySchema>;

export const SprintSchema = SprintContentSchema.extend({
  id: z.number().int(),
  projectId: z.number().int(),
  state: SprintStateSchema,
  endDate: z.iso.date(),
  totalStoryPoints: z.number().int(),
  items: z.array(SprintItemSchema),
  // * Null until the Sprint closes.
  closing: SprintClosingSchema.nullable(),
});
export type Sprint = z.infer<typeof SprintSchema>;

// * One calendar day in Phnom Penh. `remaining` is what is left at the end of that day, and null for a day the Sprint wasn't running or that hasn't come. `ideal` is null outside the Sprint's dates. `idealFrom` is set only on the day of a one-day Sprint, where the ideal line starts and ends, and holds the starting points.
export const BurndownDaySchema = z.object({
  date: z.string(),
  remaining: z.number().int().nullable(),
  ideal: z.number().nullable(),
  idealFrom: z.number().int().optional(),
});
export type BurndownDay = z.infer<typeof BurndownDaySchema>;

export const BurndownSchema = z.object({ days: z.array(BurndownDaySchema) });
export type Burndown = z.infer<typeof BurndownSchema>;

export const SprintsSchema = z.object({ canPlan: z.boolean(), sprints: z.array(SprintSchema) });
export type Sprints = z.infer<typeof SprintsSchema>;

export const SetTimelineBodySchema = TimelineSchema;

export const MoveWorkItemBodySchema = z.object({ status: WorkItemStatusSchema });
export type MoveWorkItemInput = z.infer<typeof MoveWorkItemBodySchema>;

// * A card is a Story, a Bug, or one of their Tasks. A Task has no Story Points and names its Story. canMove says whether this person may move the card, not whether the rules allow it right now.
export const BoardCardSchema = z.object({
  key: z.string(),
  title: z.string(),
  type: z.enum(["story", "bug", "task"]),
  status: WorkItemStatusSchema,
  assignee: PersonRefSchema.nullable(),
  dueDate: z.iso.date().nullable(),
  storyPoints: z.number().int().nullable(),
  storyKey: z.string().nullable(),
  blockedReason: z.string().nullable(),
  canMove: z.boolean(),
});
export type BoardCard = z.infer<typeof BoardCardSchema>;

// * `sprint` is null while the Project has no active Sprint. `people` lists everyone who has a card on the Board, ignoring the filter, so a filtered Board can still switch person.
export const BoardSchema = z.object({
  sprint: z.object({ id: z.number().int(), name: z.string(), goal: z.string(), startDate: z.iso.date(), endDate: z.iso.date() }).nullable(),
  people: z.array(PersonRefSchema),
  cards: z.array(BoardCardSchema),
});
export type Board = z.infer<typeof BoardSchema>;

export const BoardQuerySchema = z.object({ assigneeId: z.coerce.number().int().positive().optional() });

// * One row of My Work. `overdue` is true when the due date is before today in Phnom Penh time. `blockedReason` is null unless the item is Blocked.
export const MyWorkItemSchema = z.object({
  key: z.string(),
  title: z.string(),
  type: z.enum(["story", "bug", "task"]),
  status: WorkItemStatusSchema,
  project: z.object({ id: z.number().int(), key: z.string(), name: z.string() }),
  sprint: SprintReferenceSchema,
  storyKey: z.string().nullable(),
  dueDate: z.iso.date().nullable(),
  overdue: z.boolean(),
  blockedReason: z.string().nullable(),
});
export type MyWorkItem = z.infer<typeof MyWorkItemSchema>;

export const MyWorkSchema = z.object({ items: z.array(MyWorkItemSchema) });
export type MyWork = z.infer<typeof MyWorkSchema>;

// * One Story or Bug in In Review in an active Sprint of a Project where the person is Product Owner.
export const AwaitingAcceptanceItemSchema = z.object({
  key: z.string(),
  title: z.string(),
  type: z.enum(["story", "bug"]),
  project: z.object({ id: z.number().int(), key: z.string(), name: z.string() }),
  sprint: SprintReferenceSchema,
  assignee: PersonRefSchema.nullable(),
  storyPoints: z.number().int().nullable(),
});
export type AwaitingAcceptanceItem = z.infer<typeof AwaitingAcceptanceItemSchema>;

export const AwaitingAcceptanceSchema = z.object({ items: z.array(AwaitingAcceptanceItemSchema) });
export type AwaitingAcceptance = z.infer<typeof AwaitingAcceptanceSchema>;

export const SprintItemBodySchema = z.object({ key: z.string() });

// * An active Sprint takes an item only with its Assignee and Timeline in the same request. A planned Sprint ignores both.
export const AddToSprintBodySchema = SprintItemBodySchema.extend({
  assigneeId: z.number().int().optional(),
  timeline: TimelineSchema.optional(),
});
export type AddToSprintInput = z.infer<typeof AddToSprintBodySchema>;

export const OrphanReasonSchema = z.enum(["deactivated", "removed"]);
export type OrphanReason = z.infer<typeof OrphanReasonSchema>;

export const OrphanedItemSchema = z.object({
  key: z.string(),
  title: z.string(),
  type: z.enum(["story", "bug", "task"]),
  status: WorkItemStatusSchema,
  assignee: PersonRefSchema,
  reason: OrphanReasonSchema,
  sprint: SprintReferenceSchema.nullable(),
});
export type OrphanedItem = z.infer<typeof OrphanedItemSchema>;

export const OrphanedWorkSchema = z.object({ items: z.array(OrphanedItemSchema) });
export type OrphanedWork = z.infer<typeof OrphanedWorkSchema>;

// * The longest a comment or a Retrospective entry may be.
export const writtenTextMaxLength = 5000;

export const CommentInputSchema = z.object({
  body: z.string().max(writtenTextMaxLength),
  mentionIds: z.array(z.number().int()).max(50),
});
export type CommentInput = z.infer<typeof CommentInputSchema>;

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

export const RetrospectiveHeadingSchema = z.enum(["went_well", "didnt_go_well", "actions"]);
export type RetrospectiveHeading = z.infer<typeof RetrospectiveHeadingSchema>;

export const RetrospectiveEntryTextSchema = z.object({ text: z.string().max(writtenTextMaxLength) });
export type RetrospectiveEntryText = z.infer<typeof RetrospectiveEntryTextSchema>;

export const RetrospectiveEntryInputSchema = RetrospectiveEntryTextSchema.extend({ heading: RetrospectiveHeadingSchema });
export type RetrospectiveEntryInput = z.infer<typeof RetrospectiveEntryInputSchema>;

export const RetrospectiveEntrySchema = z.object({
  id: z.number().int(),
  heading: RetrospectiveHeadingSchema,
  text: z.string(),
  author: PersonRefSchema,
  createdAt: z.iso.datetime(),
  editedAt: z.iso.datetime().nullable(),
  canChange: z.boolean(),
});
export type RetrospectiveEntry = z.infer<typeof RetrospectiveEntrySchema>;

export const RetrospectiveSprintSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  state: z.enum(["active", "closed"]),
});
export type RetrospectiveSprint = z.infer<typeof RetrospectiveSprintSchema>;

// * `sprint` is null, and `sprints` is empty, while the Project has no active or closed Sprint.
export const RetrospectiveSchema = z.object({
  sprints: z.array(RetrospectiveSprintSchema),
  sprint: RetrospectiveSprintSchema.nullable(),
  canAdd: z.boolean(),
  entries: z.array(RetrospectiveEntrySchema),
});
export type Retrospective = z.infer<typeof RetrospectiveSchema>;

export const RetrospectiveQuerySchema = z.object({ sprintId: z.coerce.number().int().positive().optional() });

export const NotificationKindSchema = z.enum([
  "assigned",
  "story_content_changed",
  "story_edited",
  "mentioned",
  "in_review",
  "accepted",
  "sent_back",
  "blocked",
  "due_tomorrow",
  "overdue",
  "sprint_past_end",
]);
export type NotificationKind = z.infer<typeof NotificationKindSchema>;

// * `actor` is null for a reminder the daily job creates. `workItem` is null for a Sprint reminder, which names `sprint` instead.
export const NotificationSchema = z.object({
  id: z.number().int(),
  kind: NotificationKindSchema,
  actor: PersonRefSchema.nullable(),
  workItem: z.object({ key: z.string(), title: z.string() }).nullable(),
  sprint: z.object({ id: z.number().int(), name: z.string(), projectId: z.number().int() }).nullable(),
  createdAt: z.iso.datetime(),
  read: z.boolean(),
});
export type Notification = z.infer<typeof NotificationSchema>;

export const NotificationsSchema = z.object({
  unreadCount: z.number().int(),
  notifications: z.array(NotificationSchema),
});
export type Notifications = z.infer<typeof NotificationsSchema>;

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
  showRetrospective: get("/api/projects/:id/retrospective", RetrospectiveSchema),
  addRetrospectiveEntry: post("/api/sprints/:id/retrospective", RetrospectiveEntryInputSchema, RetrospectiveEntrySchema),
  editRetrospectiveEntry: post("/api/retrospective-entries/:id/edit", RetrospectiveEntryTextSchema, RetrospectiveEntrySchema),
  deleteRetrospectiveEntry: post("/api/retrospective-entries/:id/delete", NothingSchema, NothingSchema),
  createEpic: post("/api/projects/:id/epics", EpicContentSchema, EpicSchema),
  createBug: post("/api/projects/:id/bugs", BugContentSchema, BugSchema),
  showWorkItem: get("/api/work-items/:id", WorkItemSchema),
  editStory: post("/api/work-items/:id/edit", EditStoryBodySchema, StorySchema),
  editEpic: post("/api/work-items/:id/edit-epic", EditEpicBodySchema, EpicSchema),
  editBug: post("/api/work-items/:id/edit-bug", EditBugBodySchema, BugSchema),
  listSprints: get("/api/projects/:id/sprints", SprintsSchema),
  createSprint: post("/api/projects/:id/sprints", SprintContentSchema, SprintSchema),
  editSprint: post("/api/sprints/:id/edit", SprintContentSchema, SprintSchema),
  addToSprint: post("/api/sprints/:id/items", AddToSprintBodySchema, SprintSchema),
  removeFromSprint: post("/api/sprints/:id/items/remove", SprintItemBodySchema, SprintSchema),
  startSprint: post("/api/sprints/:id/start", NothingSchema, SprintSchema),
  showBurndown: get("/api/sprints/:id/burndown", BurndownSchema),
  closeSprint: post("/api/sprints/:id/close", CloseSprintBodySchema, SprintSchema),
  listOrphanedWork: get("/api/projects/:id/orphaned-work", OrphanedWorkSchema),
  showBoard: get("/api/projects/:id/board", BoardSchema),
  moveWorkItem: post("/api/work-items/:id/status", MoveWorkItemBodySchema, BoardCardSchema),
  acceptWorkItem: post("/api/work-items/:id/accept", NothingSchema, WorkItemSchema),
  sendBackWorkItem: post("/api/work-items/:id/send-back", CommentInputSchema, WorkItemSchema),
  showMyWork: get("/api/my-work", MyWorkSchema),
  listAwaitingAcceptance: get("/api/awaiting-acceptance", AwaitingAcceptanceSchema),
  markBlocked: post("/api/work-items/:id/blocked", MarkBlockedBodySchema, WorkItemSchema),
  removeBlocked: post("/api/work-items/:id/unblocked", NothingSchema, WorkItemSchema),
  rankBacklogItem: post("/api/work-items/:id/rank", RankBacklogItemBodySchema, NothingSchema),
  assignWorkItem: post("/api/work-items/:id/assignee", AssignWorkItemBodySchema, WorkItemSchema),
  setTimeline: post("/api/work-items/:id/timeline", SetTimelineBodySchema, WorkItemSchema),
  setStoryPoints: post("/api/work-items/:id/story-points", SetStoryPointsBodySchema, WorkItemSchema),
  createTask: post("/api/work-items/:id/tasks", TaskContentSchema, TaskSchema),
  editTask: post("/api/work-items/:id/edit-task", EditTaskBodySchema, TaskSchema),
  archiveWorkItem: post("/api/work-items/:id/archive", NothingSchema, WorkItemSchema),
  listNotifications: get("/api/notifications", NotificationsSchema),
  readNotification: post("/api/notifications/:id/read", NothingSchema, NotificationsSchema),
  readAllNotifications: post("/api/notifications/read-all", NothingSchema, NotificationsSchema),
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
