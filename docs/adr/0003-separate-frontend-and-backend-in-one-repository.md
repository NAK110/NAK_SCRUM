# Separate frontend and backend in one repository

NAK Scrum has a React frontend and an Express backend, both in TypeScript, with a PostgreSQL database. It runs with Docker Compose on the company's Linux server. The team already builds and maintains its Loan Origination System (LOS) this way, so it can reuse what it knows. We accept that each feature needs an API endpoint and code to call it.

## Considered options

- **One Next.js application.** It needs less code per feature and is one app to run. We rejected it because its server components and server actions would be new to the team, and because a second client, such as a mobile app, would need an API anyway.
- **Two repositories, as in LOS.** We rejected this because the API description has to be copied from one repository to the other. In one repository both sides share the same types, and one ticket can change both.
- **MySQL, as in LOS.** We chose PostgreSQL because it can directly enforce rules such as one active Sprint per Project. MySQL needs a workaround for that.

## Layers

[ADR 0004](./0004-layer-the-backend-as-routes-controllers-services-and-repositories.md) replaces the API and rules module layers below with four backend layers. It supersedes the sentence "Only this layer uses Prisma to reach PostgreSQL".

Each layer calls only the one below it.

1. **Frontend**: React screens. They show data and call the API. They may hide an action that a person can't perform, but they never decide whether it is allowed.
2. **API**: Express routes under `/api`, and the scheduled job. They identify the person, check the shape of the input, and call the rules module.
3. **Rules module**: every Scrum rule and permission check. It contains no Express code. Only this layer uses Prisma to reach PostgreSQL, except that Better Auth reads and writes its own sign-in and session tables.

The frontend and backend are two packages in a pnpm workspace. A third package holds the Zod schemas and types that both use for the API.

The frontend is built to static files. Both sides are served from one domain, so sign-in cookies need no cross-domain setup.

## Libraries

- **Frontend**: Vite, TanStack Router, TanStack Query, shadcn/ui, and dnd-kit, which supports the keyboard.
- **Backend**: Express 5, Prisma, and Better Auth for Google sign-in. Sessions are stored in PostgreSQL and Better Auth's session cookie cache stays off, because the cache would let a deactivated person continue until it expires.
- **Both**: Zod for checking input, Vitest for tests, and Node.js 26 with pnpm. Playwright runs the browser test.
- **Daily job**: a small scheduled container instead of a queue service.
