# NAK Scrum

A Scrum tool for one company's teams. The Product Owner supplies the work, and the Scrum Master assigns it to people with a Timeline. Terms with capital letters are defined in [`GLOSSARY.md`](./GLOSSARY.md). The design is in [`docs/architecture.md`](./docs/architecture.md).

## Requirements

- Node.js 26 and pnpm 12
- Docker, for PostgreSQL

## Start the app

```sh
pnpm install
cp .env.example .env.development
```

Edit `.env.development`:

- Set `FIRST_ADMIN_EMAIL` to the Google address of the first Administrator.
- Set `BETTER_AUTH_SECRET` to a random string of at least 32 characters.
- Fill in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from the next section.

Then run one command:

```sh
pnpm dev
```

It starts PostgreSQL in Docker, applies the database migrations, and starts the API and the frontend. Open <http://localhost:5173>. The frontend forwards every `/api` request to the API, so people use one address.

The app name comes from `APP_NAME` and defaults to "NAK Scrum".

## Environment files

The backend reads its settings with dotenv from the repository root. `NODE_ENV` picks the file:

| `NODE_ENV` | File | Set by |
|---|---|---|
| `development` | `.env.development` | `pnpm dev` |
| `test` | `.env.test` | Vitest |
| `staging` | `.env.staging` | The server |
| `production` | `.env.production` | The server |

If a file exists, its values sit between a shared `.env` and the process environment. From highest to lowest, the order is the process environment, `.env.<NODE_ENV>`, then `.env`. A missing file is fine, so Docker and CI can pass every variable through the process environment. All `.env*` files except `.env.example` are ignored by git.

The backend never defaults `NODE_ENV` to development. A server that forgets to set it loads no environment file and refuses to enable test sign-in.

## Sign in without Google in development

With `ENABLE_TEST_SIGN_IN=true` in `.env.development`, run `pnpm seed` once. It creates an Administrator and a Demo Project with a Product Owner, a Scrum Master, and a Team Member. The sign-in page then lists them, and one click signs you in. `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` still need a value, but any text works.

Anyone who can reach the API port can sign in this way, so keep it off on a shared network.

## Create the Google sign-in credentials

1. Open the [Google Cloud console](https://console.cloud.google.com/) and create or select a project.
2. Go to APIs & Services, then OAuth consent screen. Choose a user type, fill in the app name and your email address, and add your own Google account as a test user.
3. Go to APIs & Services, then Credentials. Choose Create credentials, then OAuth client ID, and set the application type to Web application.
4. Add `http://localhost:5173` under Authorized JavaScript origins.
5. Add `http://localhost:5173/api/auth/callback/google` under Authorized redirect URIs.
6. Copy the client ID and client secret into `.env.development`.

Only people who have been invited can sign in. The first Administrator is the only exception, and `FIRST_ADMIN_EMAIL` sets who that is.

## Run the tests

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm exec playwright install chromium
pnpm test:e2e
```

- `pnpm test` runs the backend tests: the services, the layer check, and the test-only sign-in check. They need the database from `pnpm dev`, or any PostgreSQL that `TEST_DATABASE_URL` points to. The backup test also needs `pg_dump`, `pg_restore`, and `psql` for PostgreSQL 17 or newer on the `PATH`. It restores a backup into two throwaway databases that it names after the test database and drops at the end. The default is `postgresql://nak:nak@localhost:5432/nak_scrum_test`. The tests create that database and apply the migrations themselves.
- `pnpm test:e2e` starts its own API and frontend on ports 3100 and 5174, and uses the `nak_scrum_e2e` database. It signs in with a test-only endpoint, because the test can't use Google. That endpoint exists only when `ENABLE_TEST_SIGN_IN=true`, and the server refuses to start with that setting in production.

### Run the tests in two worktrees at once

Two runs on the same ports or database break each other. Give every worktree except one its own values:

```sh
E2E_BACKEND_PORT=3129 E2E_FRONTEND_PORT=5229 \
E2E_DATABASE_URL=postgresql://nak:nak@localhost:5432/nak_scrum_e2e_29 pnpm test:e2e

TEST_DATABASE_URL=postgresql://nak:nak@localhost:5432/nak_scrum_test_29 pnpm test
```

The tests create the database if it is missing. The browser tests empty theirs before each run, so never point `E2E_DATABASE_URL` at a database you want to keep.

## Run it on a server

`compose.production.yaml` starts the app, PostgreSQL, the scheduled jobs, the nightly backup, and HTTPS with one command. [`docs/production.md`](./docs/production.md) covers installing, updating, and restoring a backup.

## Repository layout

| Path | Contents |
|---|---|
| `apps/frontend` | React app built with Vite |
| `apps/backend` | Express API, Better Auth, and the routes, controllers, services, and repositories in `src` |
| `packages/shared` | Zod schemas and types that the frontend and backend both use for the API |
| `e2e` | Playwright browser test |
| `deploy` | Caddy settings and the backup and restore scripts for the production containers |

Each backend layer calls only the one below it: routes call controllers, controllers call services, and services call repositories. Only `src/repositories`, Better Auth in `src/auth.ts`, and the startup files reach the database, and `apps/backend/test/architecture.test.ts` fails if that changes. See [ADR 0004](docs/adr/0004-layer-the-backend-as-routes-controllers-services-and-repositories.md).

## Change the database

Edit `apps/backend/prisma/schema.prisma`, then run `pnpm --filter @nak/backend db:migrate:dev` to create a migration.
