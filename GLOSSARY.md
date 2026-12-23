# NAK_JIRA

A project management tool for one company's Scrum teams. The Product Owner supplies the work, and the Scrum Master assigns it to people with a timeline.

## Language

### People

**Membership**:
A person's place in one Project, carrying exactly one role: Product Owner, Scrum Master, or Team Member. The same person can hold different roles in different Projects.

**Administrator**:
A person allowed to create Projects, invite people, and choose each Project's Product Owner and Scrum Master. It is separate from any Project role.
_Avoid_: Superuser, owner

**Invitation**:
An Administrator's permission for one email address to sign in. It is pending until the person signs in, and an Administrator can cancel it while it is pending. The tool sends no email, so the Administrator sends the person the link.
_Avoid_: Account, sign-up

**Deactivated**:
The state of a person who has left. They cannot sign in and their sessions end at once, but their record and history stay. An Administrator can make them active again.
_Avoid_: Deleted, disabled, removed

**Product Owner**:
The person who decides what a Project needs and writes its Epics, Stories, and Bugs.
_Avoid_: PO (in prose), client, requester

**Scrum Master**:
The person who runs a Project's Sprints and assigns its Work Items.
_Avoid_: Admin, project manager

**Team Member**:
A person who carries out Work Items, such as a developer, tester, or designer.
_Avoid_: User, resource, developer (as a role name)

**Assignee**:
The one person responsible for a Work Item. A Story's Assignee answers for the whole Story, even when its Tasks have other Assignees.
_Avoid_: Owner

### Work

**Project**:
A body of work with exactly one team, one Backlog, and its own Sprints.
_Avoid_: Board, workspace

**Work Item**:
Any Epic, Story, Bug, or Task.
_Avoid_: Issue, ticket, card

**Epic**:
A large goal that groups Stories. It is never in a Sprint and has no Assignee.

**Story**:
A need or problem stated from the user's side.
_Avoid_: Problem, requirement, feature

**Bug**:
A defect in something that already exists.
_Avoid_: Defect, incident

**Task**:
A piece of the work needed to finish one Story. A Task always belongs to exactly one Story.
_Avoid_: Sub-task, to-do

**Backlog**:
A Project's list of Work Items that are not in a Sprint.

**Story Points**:
The team's agreed estimate of a Story's or Bug's size, chosen from 1, 2, 3, 5, 8, 13.
_Avoid_: Hours, effort

**Priority**:
How urgent a Bug is: Critical, High, Medium, or Low. Stories have no Priority, because Backlog order ranks them.
_Avoid_: Severity

**Ready**:
Said of a Story or Bug that has everything it needs to enter a Sprint: a description with acceptance criteria (Story) or steps to reproduce (Bug), and Story Points.
_Avoid_: Refined, groomed

### Progress

**Status**:
The stage a Work Item has reached: To Do, In Progress, In Review, or Done.
_Avoid_: State, column

**Acceptance**:
The Product Owner's decision that a Story or Bug in review is Done.
_Avoid_: Approval, sign-off

**Blocked**:
A mark, with a reason, on a Work Item that cannot proceed. It is separate from Status.
_Avoid_: On hold, stuck

**Archived**:
Said of a Work Item that was taken out of use while its history was kept. Work Items are never deleted.
_Avoid_: Deleted, removed

### Time

**Sprint**:
A fixed-length period with a goal, a start date, and an end date. A Project has at most one active Sprint.
_Avoid_: Iteration, cycle

**Timeline**:
The start date and due date of an assigned Work Item, both inside its Sprint. It is cleared when the Sprint closes with the item unfinished.
_Avoid_: Deadline, schedule

**Overdue**:
Said of a Work Item whose due date is before today in Phnom Penh and whose Status is not Done.
_Avoid_: Late

**Due soon**:
Said of a Work Item whose due date is today or tomorrow in Phnom Penh and whose Status is not Done.
_Avoid_: Upcoming

**Scope Change**:
The addition or removal of a Work Item while its Sprint is active.
_Avoid_: Scope creep

**Burndown**:
The Story Points still to be accepted in a Sprint, day by day. A Scope Change moves it up or down.
_Avoid_: Burnup

**Capacity**:
The Story Points one person can take on in a Sprint.
_Avoid_: Availability, bandwidth

**Velocity**:
The Story Points a team has accepted in a Sprint. An unfinished Story counts zero, and Velocity is never stated per person.
_Avoid_: Speed, productivity

**Retrospective**:
The team's record, one per Sprint, of what went well, what didn't, and the actions to take.
_Avoid_: Retro, post-mortem
