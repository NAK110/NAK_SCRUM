#!/bin/sh
# * Runs backup.sh every day at BACKUP_TIME (HH:MM, in the container's time zone). A failed backup is logged and the next night tries again.
# * With --print-wait it prints the seconds until the next run and exits.
set -u

BACKUP_TIME="${BACKUP_TIME:-02:30}"

case "$BACKUP_TIME" in
  [01][0-9]:[0-5][0-9] | 2[0-3]:[0-5][0-9]) ;;
  *)
    echo "BACKUP FAILED: BACKUP_TIME must look like 02:30, not '$BACKUP_TIME'" >&2
    exit 1
    ;;
esac

# ? The leading 1 stops the shell from reading 08 and 09 as invalid octal numbers.
seconds_of_day() {
  echo $(((1$1 - 100) * 3600 + (1$2 - 100) * 60 + (1$3 - 100)))
}

seconds_until_next_run() {
  target=$(seconds_of_day "${BACKUP_TIME%%:*}" "${BACKUP_TIME##*:}" 00)
  now=$(seconds_of_day "$(date +%H)" "$(date +%M)" "$(date +%S)")
  echo $(((target - now + 86400) % 86400))
}

if [ "${1:-}" = "--print-wait" ]; then
  seconds_until_next_run
  exit 0
fi

echo "Nightly backup runs every day at $BACKUP_TIME"
while true; do
  sleep "$(seconds_until_next_run)"
  backup.sh || echo "The next backup will run tomorrow at $BACKUP_TIME" >&2
  # ! The run can finish inside the same second it started, so wait before computing the next one. Otherwise the next wait is zero and the backup runs twice.
  sleep 1
done
