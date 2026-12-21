# Statuses are fixed for all Projects

Every Project uses the same four Statuses: To Do, In Progress, In Review, and Done. Jira lets each project design its own workflow. We rejected that because it needs a workflow editor and per-project transition rules, and because Acceptance, Sprint closing, and reports all depend on knowing what In Review and Done mean. An item that cannot proceed is marked Blocked and keeps its Status, so no fifth Status is needed.
