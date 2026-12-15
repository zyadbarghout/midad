#!/bin/sh
set -eu
# Run on the Linux Docker host from the project root, with a private backup path.
backup_dir="${1:?Usage: sh deploy/backup.sh /absolute/private/backup-directory}"
case "$backup_dir" in /*) ;; *) echo 'Use an absolute backup directory.' >&2; exit 1 ;; esac
umask 077
mkdir -p "$backup_dir"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
partial="$backup_dir/midad-$stamp.zip.partial"
trap 'docker compose up -d app proxy >/dev/null' EXIT
docker compose stop app
docker compose run --rm --no-deps -T --entrypoint python app -m voice_service.backup > "$partial"
mv "$partial" "$backup_dir/midad-$stamp.zip"
echo "Backup saved to $backup_dir/midad-$stamp.zip"
