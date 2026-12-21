# Layer the backend as routes, controllers, services, and repositories

The rules module in ADR 0003 ran Prisma queries inline next to the Scrum rules. A rule could not be read without reading the query beside it, and a query could not be reused by a second action. We split the backend into four layers, each calling only the one below it.

This supersedes one sentence of ADR 0003. It said of the rules module, "Only this layer uses Prisma to reach PostgreSQL". Now only the repositories do, plus Better Auth in `auth.ts` for its own tables, and the startup files `db.ts` and `main.ts`. The rest of ADR 0003 stands.

## Decisions

- **Routes** map a path and method to a controller and attach middleware. They contain no logic.
- **Controllers** check the shape of the input with the shared Zod schemas, call one service method, and turn the result or refusal into the HTTP response. They contain no permission check and no Scrum rule.
- **Services** hold every Scrum rule, every permission check, and the transaction for each action. They contain no Express code and no Prisma queries. The rules module becomes this layer, and its method names and signatures do not change.
- **Repositories** hold every Prisma query. A repository method takes a transaction handle as its first argument, so a service can run several of them in one transaction. The repositories also open the transaction and hand the handle to the service, so a service never imports Prisma or `db.ts`. It only passes the handle back to the repositories.
- **Directories.** `routes/`, `controllers/`, `services/`, and `repositories/` under `apps/backend/src`. `auth.ts`, `db.ts`, and `main.ts` stay where they are.
- **Checked by a test.** `apps/backend/test/architecture.test.ts` fails when a layer imports one that it may not, when a service or repository imports Express, or when anything other than a repository, `auth.ts`, `db.ts`, or `main.ts` imports Prisma or `db.ts`. Only a controller may import `auth.ts` and `config.ts`, and for their types only.

## Consequences

- A database error that a service needs to handle, such as a unique violation, is translated by the repositories into a plain error class. The service never sees a Prisma error.
- The tests still call service methods against a real PostgreSQL database. They do not mock repositories.
- Two reads stay outside a transaction, as before: identifying a session on every request, and the first read of a sign-in. They use the repositories' `connection` handle.
