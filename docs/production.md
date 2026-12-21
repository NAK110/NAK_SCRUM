# Run NAK Scrum in production

This guide covers installing NAK Scrum on a Linux server, updating it, and restoring a backup. The server runs everything with Docker Compose. The containers are in [`docs/architecture.md`](./architecture.md).

| Container | Does |
|---|---|
| `web` | Caddy. Serves the app over HTTPS, gets the certificate, and forwards `/api` to `api` |
| `api` | The backend |
| `jobs` | The daily reminders, built from the same image as `api` |
| `migrate` | Applies database changes, then stops. `api` and `jobs` start only after it succeeds |
| `db` | PostgreSQL. No port is published, so only the other containers can reach it |
| `backup` | Makes a backup every night and copies it to a second location |

## What you need

- A Linux server with Docker and the Docker Compose plugin, and ports 80 and 443 open to the internet. Port 80 is for the certificate check and redirects to HTTPS.
- A domain name that points to the server.
- Google sign-in credentials for that domain. [`README.md`](../README.md#create-the-google-sign-in-credentials) shows how to create them. Use `https://<domain>` as the authorized JavaScript origin and `https://<domain>/api/auth/callback/google` as the redirect URI.
- A second backup location: a folder on the server where a network share or an offsite disk is mounted. A backup on the same disk as the database does not survive that disk failing.

## Install

1. Get the code on the server.

   ```sh
   git clone https://github.com/NAK110/NAK_JIRA.git /opt/nak-scrum
   cd /opt/nak-scrum
   ```

2. Create the settings file. It is ignored by git, so the secrets stay on the server.

   ```sh
   cp .env.example .env.production
   chmod 600 .env.production
   ```

3. Edit `.env.production`. Delete `NODE_ENV`, `DATABASE_URL`, `PORT`, `BETTER_AUTH_URL`, and `ENABLE_TEST_SIGN_IN`, because Compose sets them. Then set:

   | Setting | Value |
   |---|---|
   | `DOMAIN` | The domain name, without `https://` |
   | `POSTGRES_PASSWORD` | A random password of letters and digits. `openssl rand -hex 24` makes one |
   | `BETTER_AUTH_SECRET` | A random string. `openssl rand -base64 32` makes one |
   | `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` | The Google credentials |
   | `FIRST_ADMIN_EMAIL` | The Google address of the first Administrator |
   | `BACKUP_SECOND_FOLDER` | The folder for the second copy of each backup |
   | `TZ` | The server's time zone, for example `Asia/Phnom_Penh`. The nightly backup uses it |

   `BACKUP_FOLDER`, `BACKUP_TIME`, `BACKUP_KEEP_DAYS`, and `APP_NAME` are optional. `.env.example` explains each one.

4. Start everything with one command.

   ```sh
   docker compose --env-file .env.production -f compose.production.yaml up -d --build
   ```

   Compose names a missing setting and stops. Otherwise it builds the images, starts PostgreSQL, applies the database migrations, and starts the app, the scheduled jobs, the backup, and Caddy.

5. Open `https://<domain>` and sign in as the first Administrator. Caddy gets the certificate on the first request, so the first load can take a few seconds.

Every command below is run from `/opt/nak-scrum`. To avoid typing the options each time, add this to `.env.production`:

```sh
COMPOSE_FILE=compose.production.yaml
```

and run `docker compose --env-file .env.production <command>`.

## Check that it works

```sh
docker compose --env-file .env.production -f compose.production.yaml ps
docker compose --env-file .env.production -f compose.production.yaml logs --tail 50 api jobs backup
```

- `api` and `db` show `healthy`, `web`, `jobs`, and `backup` show `running`, and `migrate` shows `exited (0)`.
- The `jobs` log says `Daily reminders run every day at 07:00 Phnom Penh time (00:00 UTC)`, then `Daily reminders for <date>: <n> checked`.
- The `backup` log says `Nightly backup runs every day at 02:30`.
- To test the backup now, run it by hand and look for `Backup finished`:

  ```sh
  docker compose --env-file .env.production -f compose.production.yaml exec backup backup.sh
  ```

The data survives `docker compose restart`, a reboot, and a failed update, because PostgreSQL keeps its files in the `db-data` volume and every container has `restart: unless-stopped`. Do not run `docker compose down -v`, which deletes the volume.

## Update

Update in three steps. The second step applies the database changes while the old version keeps running, so a failed change stops the update before anything is replaced.

```sh
cd /opt/nak-scrum
git pull
docker compose --env-file .env.production -f compose.production.yaml build
docker compose --env-file .env.production -f compose.production.yaml run --rm migrate
docker compose --env-file .env.production -f compose.production.yaml up -d
```

If the `run --rm migrate` step prints an error and exits with a non-zero code, stop there. Each migration runs in a transaction, so a failed one leaves the database as it was, and the old `api` keeps serving. Fix the cause or go back with `git checkout <previous commit>`, then start again from `build`.

Running `up -d --build` alone is also safe for the database, because `api` and `jobs` start only after `migrate` succeeds. But Compose replaces the old `api` before it checks, so a failed change leaves the app stopped until you fix it.

Make a backup first when an update changes the database:

```sh
docker compose --env-file .env.production -f compose.production.yaml exec backup backup.sh
```

## Backups

- `backup` runs at `BACKUP_TIME` (default 02:30 in `TZ`) and writes `nak_scrum-<date>.dump` to `BACKUP_FOLDER` (default `./backups`).
- It reads the new file back to check it, then copies it to `BACKUP_SECOND_FOLDER` and compares the copy with the original.
- Both folders keep 14 days of backups (`BACKUP_KEEP_DAYS`). Older `nak_scrum-*.dump` files are removed.
- A backup that fails prints `BACKUP FAILED: <reason>` to the container log and the next night tries again. An empty or unwritable second folder counts as a failure.
- Watch for failures with:

  ```sh
  docker compose --env-file .env.production -f compose.production.yaml logs backup | grep "BACKUP FAILED"
  ```

## Daily reminders

`jobs` creates the reminders every day at 07:00 in Phnom Penh (00:00 UTC), and once each time it starts. It needs no one signed in and no `TZ` setting.

- An Assignee gets a reminder the day before an item is due, and again each day it is overdue. The Scrum Master gets the overdue reminders too.
- The Scrum Master gets a reminder each day after an active Sprint has passed its end date, until the Sprint is closed.
- Done, Archived, and unassigned items give no reminders. A deactivated person gets none.
- Each reminder has a key made from its kind, the person, the item or Sprint, and the day. A second run on the same day, such as a restart, creates nothing new.
- A run that fails prints `DAILY REMINDERS FAILED: <reason>` to the container log and the next day tries again. A restart of `jobs` also tries again at once. Watch for failures with:

  ```sh
  docker compose --env-file .env.production -f compose.production.yaml logs jobs | grep "DAILY REMINDERS FAILED"
  ```

- To run it by hand, restart the container. The log then shows the reminders it checked:

  ```sh
  docker compose --env-file .env.production -f compose.production.yaml restart jobs
  ```

## Restore a backup

A restore replaces the data with a backup, so everything entered after that backup is lost. `restore.sh` never writes into a database that already has tables, so you drop and create the database yourself first.

1. Pick the backup file. List the folder, or take the copy from the second location:

   ```sh
   ls -lt backups/
   ```

2. Stop the containers that use the database.

   ```sh
   docker compose --env-file .env.production -f compose.production.yaml stop web api jobs backup
   ```

3. Replace the empty database. This deletes the current data.

   ```sh
   docker compose --env-file .env.production -f compose.production.yaml exec db dropdb -U nak --force nak_scrum
   docker compose --env-file .env.production -f compose.production.yaml exec db createdb -U nak nak_scrum
   ```

4. Restore the file. The `backup` container has the restore script, and `backups/` is mounted at `/backups`. If the file is only in the second location, copy it into `BACKUP_FOLDER` first.

   ```sh
   docker compose --env-file .env.production -f compose.production.yaml run --rm --no-deps backup restore.sh /backups/nak_scrum-<date>.dump
   ```

   It prints `Restore finished`. If it stops with `RESTORE FAILED`, run step 3 again and fix the cause it names.

5. Start everything. Starting `api` applies any database changes that are newer than the backup.

   ```sh
   docker compose --env-file .env.production -f compose.production.yaml up -d
   ```

6. Open the app and check that the data you expect is there.

### Restore on a new server

Install as above, but stop after step 3 of "Install" and run only `up -d db`. Then do steps 3 to 6 of the restore. Use the same `BETTER_AUTH_SECRET` as before, or everyone has to sign in again.

### Test a restore without touching the live database

The backend tests do this on a throwaway database: `pnpm test` runs `apps/backend/test/backup-restore.test.ts`. It creates a database, runs `backup.sh`, restores the file into an empty database with `restore.sh`, and compares the data. It needs `pg_dump`, `pg_restore`, and `psql` for PostgreSQL 17 or newer on the `PATH`.
