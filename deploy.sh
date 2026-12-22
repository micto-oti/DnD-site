#!/usr/bin/env bash
# Run from any directory. The two Compose projects share the PostgreSQL network.
set -euo pipefail
cd -- "$(dirname -- "$0")"

die() { echo "Ошибка: $*" >&2; exit 1; }
https=0
vpn=0
for flag in "$@"; do
    case "$flag" in
        --https) https=1 ;;
        --vpn) vpn=1 ;;
        *) die "Использование: ./deploy.sh [--https [--vpn]]" ;;
    esac
done
if (( vpn && !https )); then die "Для VPN требуется --https"; fi

as_root() {
    if (( EUID == 0 )); then "$@"
    else
        command -v sudo >/dev/null || die "Для $1 нужен sudo или запуск от root."
        sudo "$@"
    fi
}

install_docker() {
    . /etc/os-release
    case " $ID ${ID_LIKE:-} " in
        *" arch "*)
            if [[ ! -s /var/lib/pacman/sync/extra.db ]]; then
                as_root pacman -Sy
            fi
            as_root pacman -S --needed --noconfirm docker docker-compose docker-buildx
            ;;
        *" debian "*|*" ubuntu "*)
            local distro=debian suite=${VERSION_CODENAME:-}
            if [[ $ID == ubuntu || -n ${UBUNTU_CODENAME:-} ]]; then
                distro=ubuntu
                suite=${UBUNTU_CODENAME:-$suite}
            fi
            as_root apt-get update
            # Keep an existing distribution engine if its own Compose v2 is available.
            if dpkg-query -W -f='${db:Status-Status}' docker.io 2>/dev/null | grep -qx installed; then
                if apt-cache show docker-compose-v2 2>/dev/null | grep '^Version:' >/dev/null; then
                    as_root apt-get install -y --no-remove docker-compose-v2
                    return
                elif apt-cache show docker-compose 2>/dev/null | grep -E '^Version: ([0-9]+:)?[2-9]\.' >/dev/null; then
                    as_root apt-get install -y --no-remove docker-compose
                    return
                fi
            fi
            if ! apt-cache show docker-compose-plugin 2>/dev/null | grep '^Version:' >/dev/null; then
                [[ $suite =~ ^[a-z0-9-]+$ ]] || die "Не удалось определить кодовое имя дистрибутива."
                as_root apt-get install -y --no-remove ca-certificates curl
                local repo="https://download.docker.com/linux/$distro"
                curl -fsS "$repo/dists/$suite/Release" -o /dev/null || die "Проверь доступность репозитория Docker для $suite."
                as_root install -d -m 0755 /etc/apt/keyrings
                curl -fsSL "$repo/gpg" | as_root tee /etc/apt/keyrings/gm-docker.asc >/dev/null
                as_root chmod 0644 /etc/apt/keyrings/gm-docker.asc
                echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/gm-docker.asc] $repo $suite stable" |
                    as_root tee /etc/apt/sources.list.d/gm-docker.list >/dev/null
                as_root apt-get update
            fi
            local packages=(docker-compose-plugin docker-buildx-plugin)
            if ! command -v dockerd >/dev/null && [[ ! -x /usr/sbin/dockerd ]]; then
                packages+=(docker-ce docker-ce-cli containerd.io)
            fi
            as_root apt-get install -y --no-remove --no-install-recommends "${packages[@]}"
            ;;
        *) die "Установи Docker Engine и Docker Compose v2 вручную для $ID." ;;
    esac
}

echo "[1/5] Проверка Docker и Compose"
if ! docker compose up --help 2>/dev/null | grep -F -- '--wait-timeout' >/dev/null ||
    { ! command -v dockerd >/dev/null && [[ ! -x /usr/sbin/dockerd ]] && ! docker info >/dev/null 2>&1; }; then
    install_docker
fi
engine=(docker)
if ! docker info >/dev/null 2>&1; then
    if ! as_root docker info >/dev/null 2>&1; then
        as_root systemctl enable --now docker
    fi
    if ! docker info >/dev/null 2>&1; then engine=(as_root docker); fi
fi
"${engine[@]}" info >/dev/null || die "Docker недоступен."
"${engine[@]}" compose up --help | grep -F -- '--wait-timeout' >/dev/null || die "Обнови Docker Compose до версии с --wait-timeout."

db() { "${engine[@]}" compose -p dnd-site -f docker-compose.yml "$@"; }
app_files=(-f compose.app.yml)
if (( https )); then app_files+=(-f compose.https.yml); fi
if (( vpn )); then
    export VPN_DIR="${VPN_DIR:-./vpn}"
    app_files+=(-f compose.vpn.yml)
fi
app() { "${engine[@]}" compose "${app_files[@]}" "$@"; }
secret() { od -An -N "$1" -tx1 /dev/urandom | tr -d ' \n'; }

echo "[2/5] Подготовка окружения"
if [[ ! -e .env ]]; then
    if "${engine[@]}" container inspect gm-table-postgres >/dev/null 2>&1 || [[ -d docker/postgres/data ]]; then
        die "Обнаружена существующая БД. Восстанови её .env перед запуском."
    fi
    password=$(secret 32)
    jwt=$(secret 64)
    (umask 077; set -C; cat > .env <<ENV
POSTGRES_USER=gm_table
POSTGRES_DB=gm_table
POSTGRES_PASSWORD=$password
POSTGRES_PORT=127.0.0.1:5432
POSTGRES_DATA_DIR=./docker/postgres/data
DATABASE_URL=postgresql://gm_table:$password@localhost:5432/gm_table
JWT_SECRET=$jwt
SERVER_PORT=40305
CLIENT_PORT=40310
DOCKER_CLIENT_PORT=40310
UPLOAD_DIR=./uploads
ENV
    )
    unset password jwt
    echo "Создан .env с уникальными секретами."
fi
db config --quiet
app config --quiet
if (( https )); then
    if (( vpn )); then
        [[ -f "$VPN_DIR/docker/vpn.conf" ]] || die "Укажи VPN_DIR с конфигурацией Nginx."
        "${engine[@]}" network inspect xordice-tunnel >/dev/null || die "Сначала запусти отдельный проект VPN."
    elif [[ -n $("${engine[@]}" ps -q --filter label=com.docker.compose.project=gm-table-app --filter label=com.docker.compose.service=vpn) ]] ||
         [[ -n $("${engine[@]}" ps -q --filter network=xordice-tunnel --filter label=com.docker.compose.service=client) ]]; then
        die "VPN запущен. Для обновления используй --https --vpn"
    fi
    mkdir -p -m 700 ../xordice-tls/config
    if [[ -f ../xordice-tls/compose.yaml ]]; then
        old_certbot=$("${engine[@]}" compose -f ../xordice-tls/compose.yaml ps -q certbot)
        [[ -z $old_certbot ]] || die "Сначала останови старый Certbot по инструкции в docs/DOCKER.md."
    fi
else
    client_id=$(app ps -aq client)
    if [[ -n $client_id && $("${engine[@]}" inspect -f '{{.Config.Image}}' "$client_id") == gm-table-nginx:local ]]; then
        die "Здесь уже настроен Nginx. Для обновления используй ./deploy.sh --https."
    fi
fi
# Compose parses quotes and interpolation. Never execute .env as shell code.
setting() { app config --environment | sed -n "s/^$1=//p"; }
uploads=$(setting DOCKER_UPLOAD_DIR)
mkdir -p -- "${uploads:-./server/uploads}"
[[ -n $(setting DATABASE_URL) && -n $(setting JWT_SECRET) ]] || die "В .env нужны DATABASE_URL и JWT_SECRET."

echo "[3/5] Сборка клиента и сервера"
app build
if (( https )); then app pull certbot; fi
echo "[4/5] Запуск PostgreSQL и применение миграций"
db up -d --no-recreate --wait --wait-timeout 120 postgres
app run --rm --no-deps -T server pnpm exec prisma migrate deploy </dev/null
echo "[5/5] Запуск приложения"
app up -d --no-build --wait --wait-timeout 120
if (( https )); then
    # Check the served chain and domain through the internal Compose network.
    app exec -T server node -e '
    const https = require("node:https");
    const deadline = Date.now() + 150000;
    function check() {
        const req = https.get({host: "client", servername: "xordice.org",
            headers: {Host: "xordice.org"}, agent: false, timeout: 5000}, res => {
            res.resume();
            if (res.statusCode !== 200) throw new Error("HTTP " + res.statusCode);
        });
        req.on("timeout", () => req.destroy(new Error("Timeout")));
        req.on("error", err => {
            if (Date.now() >= deadline) throw err;
            setTimeout(check, 3000);
        });
    }
    check();' || die "HTTPS не готов. Проверь DNS, доступность TCP/80 и логи client и certbot."
    app ps
    echo "GM Table запущен на https://xordice.org"
    exit 0
fi
app exec -T client node -e '
(async () => {
    for (let i = 0; i < 30; i++) {
        try {
            if ((await fetch("http://127.0.0.1:5173/")).ok) return;
        } catch {}
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    throw new Error("Vite не отвечает");
})();'
app ps
port=$(setting DOCKER_CLIENT_PORT)
echo "GM Table запущен. На сервере открой http://localhost:${port:-40310}/"
