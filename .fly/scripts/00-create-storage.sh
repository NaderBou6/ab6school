#!/usr/bin/env sh

set -e

mkdir -p /var/www/html/bootstrap/cache \
    /var/www/html/storage/framework/views \
    /var/www/html/storage/framework/sessions \
    /var/www/html/storage/framework/cache/data

chown -R www-data:www-data /var/www/html/bootstrap/cache /var/www/html/storage
chmod -R 775 /var/www/html/bootstrap/cache /var/www/html/storage
