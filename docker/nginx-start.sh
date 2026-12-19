#!/bin/sh
set -eu
live=/etc/letsencrypt/live/xordice.org
enabled=/etc/nginx/tls-enabled
mkdir -p "$enabled"
# The first HTTP-01 challenge must work before a certificate exists.
version() {
    if [ -s "$live/fullchain.pem" ] && [ -s "$live/privkey.pem" ]; then
        cksum "$live/fullchain.pem"
    fi
}
current=$(version)
if [ -n "$current" ]; then
    cp /etc/nginx/xordice-https.conf "$enabled/site.conf"
else
    rm -f "$enabled/site.conf"
fi
(
    while sleep 30; do
        next=$(version)
        if [ -n "$next" ] && [ "$current" != "$next" ]; then
            cp /etc/nginx/xordice-https.conf "$enabled/site.conf"
            if nginx -t && nginx -s reload; then current=$next; fi
        fi
    done
) &
exec nginx -g 'daemon off;'
