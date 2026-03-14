#!/usr/bin/env sh

# Run user scripts, if they exist
for f in /var/www/html/.fly/scripts/*.sh; do
    # Bail out this loop if any script exits with non-zero status code
    bash "$f" -e
done

# Ensure public storage symlink exists (idempotent)
if [ -f /var/www/html/artisan ]; then
    php /var/www/html/artisan storage:link >/dev/null 2>&1 || true
fi

if [ $# -gt 0 ]; then
    # If we passed a command, run it as root
    exec "$@"
else
    exec supervisord -c /etc/supervisor/supervisord.conf
fi
