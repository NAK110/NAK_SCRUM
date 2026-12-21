FROM postgres:17-alpine
RUN apk add --no-cache tzdata
COPY deploy/backup.sh deploy/backup-schedule.sh deploy/restore.sh /usr/local/bin/
ENTRYPOINT []
CMD ["backup-schedule.sh"]
