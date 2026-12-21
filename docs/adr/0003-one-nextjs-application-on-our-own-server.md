# One Next.js application on our own server

NAK Scrum is one TypeScript application built with Next.js, PostgreSQL, Drizzle, and shadcn/ui. It runs with Docker Compose on the company's Linux server. We chose one application over a separate frontend and backend because one person runs it for about 15 people, and one application is easier to deploy, back up, and update. We chose our own server over Vercel, so the code must not depend on services that only Vercel provides.

All Scrum rules live in one rules module that has no Next.js code in it. If another client ever needs a separate backend, that module can move without being rewritten.

## Frontend and backend

Both are in the one application, in three layers. Each layer calls only the one below it.

1. **Screens** (frontend): React pages built with shadcn/ui. They show data and send actions.
2. **Server entry points** (backend): Next.js server components, server actions, and the scheduled jobs. They identify the person and call the rules module.
3. **Rules module** (backend): every Scrum rule and permission check. Only this layer uses Drizzle to reach PostgreSQL, except that Better Auth reads and writes its own sign-in and session tables.

There is no separate public API, because no other client needs one yet.

## Supporting choices

- **Better Auth** for Google sign-in. Sessions are stored in PostgreSQL and its session cookie cache stays off, because the cache would let a deactivated person continue until it expires.
- **Zod** for checking input in the browser and on the server.
- **Vitest** for the rules module tests and **Playwright** for the browser test.
- **dnd-kit** for drag and drop, because it supports the keyboard.
- **A small scheduled container** for the daily job, instead of a queue service.
- **Node.js 26** and **pnpm**.
