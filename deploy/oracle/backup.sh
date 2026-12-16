#!/bin/bash
set -euo pipefail
umask 077
cd /opt/revo-astro-prod/backups
exec 9>.backup.lock
flock -n 9 || exit 0
db=$(docker ps -q --filter volume=revo-astro-production-pg --filter label=com.docker.compose.service=postgres)
[[ -n "$db" && "$db" != *$'\n'* ]]
file="production-$(date -u +%Y%m%d-%H%M%S).dump"
trap 'rm -f -- "$file.partial"' EXIT
docker exec "$db" pg_dump -U revo -Fc revo >"$file.partial"
docker exec -i "$db" pg_restore -f /dev/null <"$file.partial"
mv "$file.partial" "$file"
find . -maxdepth 1 -type f -name 'production-????????-??????.dump' -mtime +6 -delete
