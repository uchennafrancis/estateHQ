#!/bin/sh
# One compressed dump a day, kept for BACKUP_KEEP_DAYS, plus a running copy of any photos kept on
# this server (photo files never change, so only new ones are copied). Runs in the postgres image.
set -eu

while true; do
	name="estatehq-$(date +%Y%m%d-%H%M%S).dump"
	# Written under a temporary name first, so a half-finished dump never looks complete.
	if pg_dump --format=custom --file="/backups/.partial" && mv /backups/.partial "/backups/$name" &&
		mkdir -p /backups/photos && cp -ru /photos/. /backups/photos/; then
		echo "Backup written: $name"
		find /backups -name 'estatehq-*.dump' -mtime "+${BACKUP_KEEP_DAYS:-14}" -delete
		sleep 86400
	else
		echo "Backup FAILED, trying again in 10 minutes" >&2
		sleep 600
	fi
done
