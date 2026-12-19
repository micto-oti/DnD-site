#!/bin/bash
set -eu
cd -- "$(dirname -- "$0")"
if [[ -x ../xordice-vpn/tools/usr/bin/qrencode ]]; then
    export PATH="$PWD/../xordice-vpn/tools/usr/bin:$PATH"
    export LD_LIBRARY_PATH="$PWD/../xordice-vpn/tools/usr/lib/x86_64-linux-gnu"
fi
exec python3 docker/vpn.py "$@"
