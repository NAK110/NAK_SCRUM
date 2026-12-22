# Architecture

The design of NAK Scrum for Release 1. Terms with capital letters are defined in [`GLOSSARY.md`](../GLOSSARY.md). The reasons for the main choices are in [`docs/adr/`](./adr/).

If the code and this document disagree, the ticket that changed the code should also update this document.

## System architecture

Everything inside the server box is a Docker Compose container on the company's Linux server.

```mermaid
flowchart TB
    browser["Browser<br/>React app"]
    google["Google<br/>sign-in"]
    offsite[("Second backup<br/>location")]

    subgraph server["Company Linux server"]
        web["web<br/>HTTPS, static files, and /api proxy"]
        subgraph backend["Backend image, used by two containers"]
            api["api<br/>Express routes, controllers, and Better Auth"]
            jobs["jobs<br/>daily reminders"]
            services["Services<br/>every Scrum rule and permission check"]
            repositories["Repositories<br/>every database query"]
        end
        db[("db<br/>PostgreSQL")]
        backup["backup<br/>nightly copy"]
    end

    browser -->|HTTPS| web
    browser -->|sign-in page| google
    web -->|/api| api
    api -->|checks the sign-in| google
    api --> services
    jobs --> services
    services --> repositories
    repositories -->|Prisma| db
    api -->|Better Auth tables only| db
    backup -->|reads| db
    backup -->|copies| offsite
```

- Only `web` accepts connections from outside. PostgreSQL can't be reached from the internet.
- `api` and `jobs` run the same image with a different start command, so both use the same services.
- `jobs` runs the daily reminders at 07:00 Phnom Penh time and once when it starts. It calls `sendDailyReminders(now)` in the services with the current time and has no database access of its own. A failed run is logged as `DAILY REMINDERS FAILED: <reason>` and the next day runs as usual.
- A one-time `migrate` container applies the database migrations before `api` and `jobs` start. If a migration fails, they don't start.
- `backup` writes a dump every night, copies it to a second folder, and keeps 14 days in both. [`docs/production.md`](./production.md) covers the setup, updates, and restores.

## Backend layers

The backend has four layers under `apps/backend/src`. Each calls only the one below it, and a test fails if one skips a layer or calls upward. The reasons are in [ADR 0004](./adr/0004-layer-the-backend-as-routes-controllers-services-and-repositories.md).

| Layer | Directory | Does | Does not |
|---|---|---|---|
| Routes | `routes/` | Map a path and method to a controller and attach middleware | Contain logic |
| Controllers | `controllers/` | Check the shape of the input with the shared Zod schemas, call one service method, and turn the result or refusal into the HTTP response | Check permissions or apply Scrum rules |
| Services | `services/` | Hold every Scrum rule, every permission check, and the transaction for each action | Import Express or write Prisma queries |
| Repositories | `repositories/` | Hold every Prisma query. Each method takes a transaction handle, so a service can run several in one transaction | Decide whether an action is allowed |

`auth.ts`, `db.ts`, and `main.ts` stay at the top of `src`. Better Auth in `auth.ts` reads and writes its own sign-in and session tables, and `main.ts` and `db.ts` create the database client.

## One action from click to database

This is what happens when an Assignee moves a Story to In Review.

```mermaid
sequenceDiagram
    actor A as Assignee
    participant F as Frontend
    participant P as API
    participant R as Services
    participant D as PostgreSQL

    A->>F: Drags the Story to In Review
    F->>P: Sends the Story, new Status, and version
    P->>D: Looks up the session
    P->>P: Checks the shape of the input
    P->>R: Change Status, as this person, at this time
    R->>D: Starts a transaction and reads the Story and its Tasks
    alt Allowed
        R->>D: Saves Status, History Event, and Notification
        R-->>P: Updated Story
        P-->>F: Success
        F-->>A: Card stays in In Review
    else A Task is still open
        R-->>P: Refusal with the list of open Tasks
        P-->>F: Refusal
        F-->>A: Card returns and the open Tasks are listed
    end
```

## Data flow

### Level 0: the whole system

```mermaid
flowchart LR
    po["Product Owner"]
    sm["Scrum Master"]
    tm["Team Member"]
    ad["Administrator"]
    google["Google"]
    sys(("NAK Scrum"))

    po -->|Epics, Stories, Bugs, ranking, Acceptance| sys
    sys -->|items to review, progress| po
    sm -->|Story Points, Sprints, assignments, Timelines| sys
    sys -->|Blocked and overdue items, Sprint progress| sm
    tm -->|Status, Tasks, Bugs, Blocked reasons| sys
    sys -->|assigned work, review results| tm
    ad -->|invitations, Projects, roles| sys
    google -->|verified email address| sys
```

### Level 1: inside the system

Round shapes are processes, and cylinders are stored data. To keep the diagram readable, it leaves out three flows: every process reads D1 to check permissions, processes 2 to 6 all write to D4, and people read the Backlog, Board, and notifications from the stored data.

```mermaid
flowchart LR
    ad["Administrator"]
    po["Product Owner"]
    sm["Scrum Master"]
    tm["Team Member"]
    google["Google"]

    p1(["1. Manage access"])
    p2(["2. Prepare the Backlog"])
    p3(["3. Plan and start a Sprint"])
    p4(["4. Do the work"])
    p5(["5. Accept or send back"])
    p6(["6. Close the Sprint"])
    p7(["7. Notify people"])

    d1[("D1 People and Memberships")]
    d2[("D2 Work Items")]
    d3[("D3 Sprints")]
    d4[("D4 History Events")]
    d5[("D5 Notifications")]

    ad -->|invitations, Projects, roles| p1
    google -->|verified email address| p1
    p1 --> d1

    po -->|Epics, Stories, Bugs, ranking| p2
    tm -->|Bugs| p2
    sm -->|Story Points| p2
    p2 <--> d2

    sm -->|Sprints, Assignees, Timelines| p3
    d2 -->|Ready items| p3
    p3 -->|Assignee, Timeline, Sprint| d2
    p3 --> d3

    tm -->|Status, Tasks, Blocked reasons| p4
    p4 <--> d2

    po -->|decision, comment| p5
    d2 -->|items in In Review| p5
    p5 -->|Done or In Progress| d2

    sm -->|destination of each item| p6
    d2 -->|unfinished items| p6
    p6 -->|new Sprint or Backlog| d2
    p6 -->|result of the Sprint| d3

    d4 -->|what changed| p7
    d2 -->|due dates| p7
    d3 -->|end dates| p7
    p7 --> d5
```

## Database

The diagrams use database names. `Person` is separate from the Better Auth `user` table, because a person exists from the moment they are invited, before their first sign-in.

A `PERSON` row is created when an Administrator invites an address. The first Administrator's row is created at first sign-in, without an `INVITATION`. A person can sign in unless they are deactivated or every one of their invitations was cancelled before they ever signed in. Signing in with a pending invitation accepts it and takes the person's name from Google.

Every `id` is a number that PostgreSQL assigns, as in LOS. Only the Better Auth tables use the text ids that the library creates. People never see an `id`. They see a key such as `NAK-12`, made from the Project's `key` and the Work Item's `number`.

### People, Projects, and Sprints

```mermaid
erDiagram
    PERSON ||--o| AUTH_USER : "signs in as"
    PERSON ||--o{ INVITATION : receives
    PERSON ||--o{ MEMBERSHIP : has
    PROJECT ||--o{ MEMBERSHIP : has
    PROJECT ||--o{ SPRINT : runs
    PROJECT ||--o{ WORK_ITEM : contains
    SPRINT |o--o{ WORK_ITEM : "currently holds"
    SPRINT ||--o{ SPRINT_RESULT : "ended with"
    SPRINT ||--o{ RETROSPECTIVE_ENTRY : "is reviewed in"
    PERSON ||--o{ RETROSPECTIVE_ENTRY : writes
    WORK_ITEM ||--o{ SPRINT_RESULT : "is recorded in"

    PERSON {
        int id PK
        string email UK
        string name
        boolean is_administrator
        timestamp deactivated_at "null when active"
    }
    AUTH_USER {
        string id PK "managed by Better Auth"
        int person_id FK, UK
    }
    INVITATION {
        int id PK
        int person_id FK
        int invited_by_id FK
        timestamp created_at
        timestamp accepted_at
        timestamp cancelled_at
    }
    PROJECT {
        int id PK
        string name
        string key UK "for example NAK"
        int sprint_length_days "default 14"
        int next_item_number
    }
    MEMBERSHIP {
        int id PK
        int project_id FK
        int person_id FK
        enum role "product_owner, scrum_master, team_member"
        timestamp removed_at "null when current"
    }
    SPRINT {
        int id PK
        int project_id FK
        string name
        string goal
        date start_date
        date end_date
        enum state "planned, active, closed"
        timestamp started_at
        timestamp closed_at
    }
    SPRINT_RESULT {
        int sprint_id PK, FK
        int work_item_id PK, FK
        enum status_at_close
        int story_points
        int assignee_id FK
        enum destination "none, sprint, backlog"
        int destination_sprint_id FK "set only when destination is sprint"
    }
    RETROSPECTIVE_ENTRY {
        int id PK
        int sprint_id FK
        enum heading "went_well, didnt_go_well, actions"
        text text
        int author_id FK
        timestamp created_at
        timestamp edited_at
    }
```

`SPRINT_RESULT` is written once, when a Sprint closes. An unfinished item then moves to another Sprint or the Backlog, so the closed Sprint needs its own record of what it held.

A Sprint has exactly one Retrospective, so `RETROSPECTIVE_ENTRY` hangs off the Sprint and there is no Retrospective table. Only active and closed Sprints take entries. Any member of the Project adds them, only the author edits or deletes one, and an Administrator who isn't a member can only read. A deleted entry is removed from the table. An entry's text has the same length limit as a comment. An action is plain text with no Assignee, because it isn't a Work Item.

### Work Items and what happens to them

```mermaid
erDiagram
    WORK_ITEM |o--o{ WORK_ITEM : "Epic groups Stories"
    WORK_ITEM |o--o{ WORK_ITEM : "Story splits into Tasks"
    PERSON |o--o{ WORK_ITEM : "is Assignee of"
    WORK_ITEM ||--o{ ACCEPTANCE_CRITERION : has
    WORK_ITEM ||--o{ COMMENT : has
    WORK_ITEM ||--o{ HISTORY_EVENT : records
    WORK_ITEM |o--o{ NOTIFICATION : "is about"
    PERSON ||--o{ COMMENT : writes
    COMMENT ||--o{ MENTION : contains
    PERSON ||--o{ MENTION : "is named in"
    PERSON ||--o{ HISTORY_EVENT : causes
    PERSON ||--o{ NOTIFICATION : receives

    WORK_ITEM {
        int id PK
        int project_id FK
        int number "unique in the Project"
        enum type "epic, story, bug, task"
        string title
        text description
        text steps_to_reproduce "Bug only"
        enum status "an Epic keeps To Do and ignores it"
        int epic_id FK "Story only"
        int story_id FK "Task only"
        int sprint_id FK "Story and Bug only"
        int created_by_id FK
        int assignee_id FK
        int story_points "Story and Bug only"
        enum priority "Bug only"
        string backlog_rank "Story and Bug only"
        date start_date
        date due_date
        string blocked_reason "null when not Blocked"
        int accepted_by_id FK
        timestamp accepted_at
        timestamp archived_at
        int version "refuses outdated saves"
    }
    ACCEPTANCE_CRITERION {
        int id PK
        int work_item_id FK
        int position
        text text
    }
    COMMENT {
        int id PK
        int work_item_id FK
        int author_id FK
        text body
        timestamp created_at
        timestamp edited_at
    }
    MENTION {
        int comment_id PK, FK
        int person_id PK, FK
    }
    HISTORY_EVENT {
        int id PK
        int work_item_id FK
        int sprint_id FK "Sprint of a Scope Change, otherwise null"
        int actor_id FK
        enum kind "created, title_changed, description_changed, acceptance_criteria_changed, assignee_changed, timeline_changed, scope_added, scope_removed, status_changed, carried_over, and others later"
        json old_value
        json new_value
        timestamp occurred_at
    }
    NOTIFICATION {
        int id PK
        int recipient_id FK
        int actor_id FK "null for a reminder"
        int work_item_id FK "null for a Sprint reminder"
        int sprint_id FK "Sprint reminders only"
        enum kind "assigned, story_content_changed, story_edited, mentioned, in_review, accepted, sent_back, blocked, due_tomorrow, overdue, sprint_past_end"
        string once_key UK "null for an action, set for a reminder"
        timestamp created_at
        timestamp read_at
    }
```

### Rules the database enforces itself

The services check everything first. These constraints also protect the data when two people act at the same moment.

| Rule | Constraint |
|---|---|
| One active Sprint per Project | Unique `project_id` on `SPRINT` where `state` is active |
| One Product Owner and one Scrum Master per Project | Unique `project_id` and `role` on `MEMBERSHIP` where the role is one of those two and `removed_at` is null |
| One pending Invitation per person | Unique `person_id` on `INVITATION` where `accepted_at` and `cancelled_at` are null |
| One Membership per person per Project | Unique `project_id` and `person_id` on `MEMBERSHIP` |
| Keys are never reused | Unique `project_id` and `number` on `WORK_ITEM`. A new number comes from an increment of `PROJECT.next_item_number`, which locks the Project row, so two Stories created at once get different numbers |
| History can't be edited | A trigger on `HISTORY_EVENT` refuses every update and delete |
| Two people can't overwrite each other | A save matches `WORK_ITEM` on its `version` and adds 1, so a second save of the same version changes no row and is refused |
| Fields fit the type | Checks on `WORK_ITEM`, for example that a Task has a `story_id` and an Epic has no `sprint_id` |
| A Sprint length is positive | Check that `sprint_length_days` is greater than 0 |
| Story Points are allowed values | Check that `story_points` is 1, 2, 3, 5, 8, or 13, and that only a Story or Bug has one |
| A Timeline is in order | Check that `start_date` isn't after `due_date`, and that an item has both dates or neither |
| An Epic has no Assignee or Timeline | Checks on `WORK_ITEM` that `assignee_id` and `start_date` are null for an Epic |
| A Sprint is in order | Check that `SPRINT.start_date` isn't after `end_date` |
| Only a Story or Bug is in a Sprint | Check that `WORK_ITEM.sprint_id` is null unless the type is story or bug |

A database check can't look at another row. The services alone therefore check that an Assignee is an active Team Member of the Project, that a Timeline fits its Sprint, that a Task's Timeline fits its Story, that a planned Sprint's new dates keep every Timeline inside them, and that `epic_id` and `story_id` point to the right type in the same Project.

The Backlog order is the `backlog_rank` text of each Story and Bug, sorted ascending. A new item takes its number as its rank. When the Product Owner moves an item, the service locks the Project row and renumbers every rank from 1, so ranks stay in order and a new item still sorts last.

An Epic's Status and a Task's Sprint aren't stored. They are worked out from the Stories.

A Sprint's `end_date` is stored when the Sprint is created or edited. It is `start_date` plus the Project's `sprint_length_days` minus 1, so a 14-day Sprint covers 14 calendar days including its first and last day. The Backlog is the Stories and Bugs with no `sprint_id`. An item taken out of a planned Sprint returns to the top of the Backlog, and the Backlog ranks are renumbered from 1, as when the Product Owner moves an item. Items move in and out while the Sprint is planned or active. An item that leaves a Sprint loses its Timeline and its Tasks' Timelines, and each clearing is a History Event. It keeps its Assignee.

Adding or removing an item while the Sprint is active is a Scope Change. Each one is one `HISTORY_EVENT` on the item with `sprint_id` set to the Sprint, `actor_id` as the author, and `occurred_at` as the date. The kind is `scope_added` or `scope_removed`. `scope_added` has a null `old_value` and a `new_value` of `{ "sprintName", "storyPoints" }`. `scope_removed` has the same object as `old_value` and a null `new_value`. `storyPoints` is the item's Story Points at that moment, so Release 2 can add them up per Sprint by filtering on `sprint_id` and the two kinds. An item added to an active Sprint must be Ready and arrives with its Assignee and Timeline in the same action, so the same transaction also writes a `timeline_changed` event and, when the Assignee changes, an `assignee_changed` event. A Done item can't be removed, and an item already in any Sprint must leave it before it joins the active one.

The Scrum Master's list of open work without an active Assignee is worked out when asked and stores nothing. It holds every open Story, Bug, and Task, outside a closed Sprint, whose Assignee is deactivated or is no longer a Team Member of the Project. A Story's description and acceptance criteria edits during a Sprint are ordinary History Events, and the notification for them reads those events.

A `NOTIFICATION` records what happened and who it is for. It says nothing about how it is delivered, so the in-app list reads it now and Release 2 can send the same rows to Telegram. An action creates its notifications in its own transaction, right after its History Event. The person who did the action is never a recipient. These are the recipients:

| Kind | Recipient | Created by |
|---|---|---|
| `assigned` | The new Assignee | Assigning, and adding an item to the active Sprint with an Assignee |
| `story_content_changed` | The Assignee | The Product Owner or Scrum Master changing a Story's description or acceptance criteria |
| `story_edited` | The Scrum Master | Any saved edit of a Story in the active Sprint |
| `mentioned` | Each mentioned person | Writing a comment, and editing one to add a mention |
| `in_review` | The Product Owner | A Story or Bug moving to In Review |
| `accepted`, `sent_back` | The Assignee | The Product Owner's decision |
| `blocked` | The Scrum Master | Marking an item Blocked |
| `due_tomorrow`, `overdue`, `sprint_past_end` | The Assignee, the Scrum Master, or both | The daily job, with no actor |

`once_key` is unique, and a repeated key is skipped without an error. The daily job gives each reminder a key made from its kind, recipient, item or Sprint, and day, so running it twice on one day creates nothing new. The day is the calendar day in Phnom Penh (UTC+7), so the day changes at 17:00 UTC. In one transaction the job reads the open items in active Sprints with an Assignee and a due date, and the active Sprints past their end date. `due_tomorrow` goes to the Assignee when the due date is tomorrow. `overdue` goes to the Assignee and the Scrum Master when the due date is before today, and repeats each day until the item is Done or the date changes. `sprint_past_end` goes to the Scrum Master from the day after the end date, and repeats each day until the Sprint closes. Done, Archived, and unassigned items get nothing, and a deactivated Assignee or Scrum Master is not a recipient. A person can list and mark only their own notifications. Another person's notification answers as not found.

Starting a Sprint locks the Project row, like ranking the Backlog does. Adding an item, removing one, changing the Sprint's dates, setting a Timeline, and starting all take the same lock, so a start never races an item that still lacks an Assignee or a Timeline. The partial unique index is the last guard against a second active Sprint.

The Board shows the Stories, Bugs, and Tasks of the Project's active Sprint in four fixed columns. A move changes `WORK_ITEM.status` and writes a `status_changed` History Event. Its old and new values are each `{ "status": ..., "sprint": { "id": ..., "name": ... } }`, so the event names the Sprint without a separate column. A move takes the Project lock, like creating a Task does, so a Story can't enter In Review at the same moment as a Task is added to it. A Team Member may move only the cards assigned to them, the Scrum Master may move any card, a Story or Bug never moves to Done or out of In Review on the Board because that is Acceptance, and a Task needs no Acceptance.

Closing a Sprint takes the Project lock and is one transaction. The Scrum Master sends one destination for every unfinished Story and Bug, each the id of a planned Sprint of the same Project or null for the Backlog. An item in In Review is unfinished. Without a destination for each, the close is refused with `DestinationsMissing` and the keys that lack one in `unplaced`, and nothing changes. For each unfinished item the same transaction clears its Timeline and its Tasks' Timelines (each a `timeline_changed` event), writes one `carried_over` event with the closed Sprint as `sprint_id`, `{ "sprint": { id, name } }` as the old value and `{ "sprint": { id, name } or null }` as the new value (null is the Backlog), and sets the new Sprint. Items sent to the Backlog go to the top, in the order they had in the Sprint. The item keeps its Assignee, Story Points, and Tasks with their Statuses, and keeps its Status, except an item in In Review, which goes back to In Progress with a `status_changed` event. Acceptance needs an active Sprint, so an item left in In Review could never be accepted after the close. A Blocked mark can be removed only in an active Sprint, so the close also removes the mark and writes an `unblocked` event with the Scrum Master as actor, the old reason, and the closed Sprint. Taking an item out of an active Sprint follows the same two rules. Closing writes no `scope_added` or `scope_removed` event, because those are Scope Changes only. It also writes one `SPRINT_RESULT` row for every Story and Bug in the Sprint, with `status_at_close`, `story_points`, and `assignee_id` as they were, and sets `closed_at`. A Done item has destination `none` and stays in the closed Sprint. The accepted Story Points of a closed Sprint add up the `SPRINT_RESULT` rows that are Done, so an unfinished Story counts zero there. Every member of the Project, and an Administrator, can read a closed Sprint with its finished and unfinished items. A Sprint never closes by itself. The services also answer which active Sprints have an end date before today in Phnom Penh, for the reminder job.

The Burndown of an active or closed Sprint is worked out when asked and stores nothing. `GET /api/sprints/:id/burndown` returns one entry per Phnom Penh calendar day with `remaining`, the Story Points not yet accepted at the end of that day, and `ideal`. The items are the Stories and Bugs in the Sprint now (or in its `SPRINT_RESULT` rows once closed) plus any with a `scope_added` or `scope_removed` event for it. Planning before the start writes no event, so an item's presence on a day comes from its last Scope Change up to that day, or else from the first one after it. Its points on a day are the `old_value` of the first later `story_points_changed` event, or else its current points. An item stops counting at the `status_changed` event that makes it Done. Nothing after `closed_at` counts, and closing itself lowers nothing. `ideal` runs from the points at `started_at` on the start date to zero on the end date and is null outside those dates. A one-day Sprint has both ends on one day, so that day also carries `idealFrom`, the starting points. The days widen when a Sprint starts before its start date, or closes or is still running after its end date, and `remaining` is null before the start, after the close, and for days to come. A planned Sprint is refused with `SprintNotStarted`, and every member and an Administrator can read the others.

A refusal can carry details for the screen, such as the pieces an item is missing when it isn't Ready. The API sends them next to the refusal name, as in `{ "refusal": "ItemNotReady", "missing": ["story_points"] }`.

## How states change

### Story and Bug

```mermaid
stateDiagram-v2
    direction LR
    state "To Do" as todo
    state "In Progress" as doing
    state "In Review" as review
    state "Done" as done

    [*] --> todo
    todo --> doing: Assignee starts
    doing --> todo: Assignee puts it back
    doing --> review: all Tasks are Done
    review --> doing: Product Owner sends it back with a comment
    review --> done: Product Owner accepts
    done --> [*]
```

A Task uses the same Statuses, but its Assignee marks it Done and no Acceptance is needed. The Scrum Master can make any of the Assignee's moves. Blocked isn't a Status, so it doesn't appear here.

### Sprint

```mermaid
stateDiagram-v2
    direction LR
    state "Planned" as planned
    state "Active" as active
    state "Closed" as closed

    [*] --> planned
    planned --> active: every Story and Bug has an Assignee and a Timeline, and no other Sprint is active
    active --> closed: every unfinished item has a destination
    closed --> [*]
```
