#!/usr/bin/env bash
# Run from any directory. The two Compose projects share the PostgreSQL network.
set -euo pipefail
cd -- "$(dirname -- "$0")"

die() { echo "Ошибка: $*" >&2; exit 1; }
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
app() { "${engine[@]}" compose -f compose.app.yml "$@"; }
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
# Compose parses quotes and interpolation. Never execute .env as shell code.
setting() { app config --environment | sed -n "s/^$1=//p"; }
uploads=$(setting DOCKER_UPLOAD_DIR)
mkdir -p -- "${uploads:-./server/uploads}"
[[ -n $(setting DATABASE_URL) && -n $(setting JWT_SECRET) ]] || die "В .env нужны DATABASE_URL и JWT_SECRET."

echo "[3/5] Сборка клиента и сервера"
app build
echo "[4/5] Запуск PostgreSQL и применение миграций"
db up -d --no-recreate --wait --wait-timeout 120 postgres
app run --rm --no-deps -T server pnpm exec prisma migrate deploy </dev/null
echo "[5/5] Запуск приложения"
app up -d --no-build --wait --wait-timeout 120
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
