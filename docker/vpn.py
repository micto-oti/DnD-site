import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import uuid

root = Path("../xordice-vpn")
runtime = root / "runtime"
db = root / "users.json"
compose = ["docker", "compose", "-f", "compose.app.yml", "-f", "compose.https.yml",
           "-f", "compose.vpn.yml"]


def write(path, data, mode):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2))
    tmp.chmod(mode)
    tmp.replace(path)


def config(users):
    active = [{"id": u["id"]} for u in users.values() if u["enabled"]]
    return {
        "log": {"loglevel": "warning", "access": "none"},
        "inbounds": [{
            "port": 8080, "protocol": "vless",
            "settings": {"decryption": "none", "clients": active},
            "streamSettings": {"network": "xhttp", "xhttpSettings": {"path": "/vpn-xhttp/"}}
        }],
        "routing": {"domainStrategy": "IPOnDemand", "rules": [
            {"type": "field", "port": "22,25,465,587,5432,5435", "outboundTag": "deny"},
            {"type": "field", "ip": ["geoip:private", "89.124.4.185/32"], "outboundTag": "deny"}
        ]},
        "outbounds": [
            {"protocol": "freedom", "streamSettings": {"sockopt": {"domainStrategy": "ForceIPv4"}}},
            {"protocol": "blackhole", "tag": "deny"}
        ]
    }


def main(args):
    if args in (["list"], ["init"]):
        cmd, name = args[0], None
    elif (len(args) == 2 and args[0] in ("add", "show", "qr", "reset", "disable", "enable", "remove")
          and re.fullmatch(r"[a-zA-Z0-9_-]{1,32}", args[1])):
        cmd, name = args
    else:
        sys.exit("./vpn.sh list | add/show/qr/reset/disable/enable/remove NAME")

    os.umask(0o077)
    root.mkdir(exist_ok=True)
    root.chmod(0o700)
    lock = (root / ".lock").open("a")
    fcntl.flock(lock, fcntl.LOCK_EX)
    users = json.loads(db.read_text()) if db.exists() else {}
    if not db.exists() and (runtime / "config.json").exists():
        sys.exit("Восстанови users.json")
    if cmd == "list":
        for key, user in users.items():
            print(key, "enabled" if user["enabled"] else "disabled")
        return
    if cmd == "add":
        if name in users:
            sys.exit("Имя уже используется")
        users[name] = {"id": str(uuid.uuid4()), "enabled": True}
    elif cmd == "init":
        pass
    elif name not in users:
        sys.exit("Нет такого пользователя")
    elif cmd in ("show", "qr"):
        if not users[name]["enabled"]:
            sys.exit("Доступ отключён")
        link = (f"vless://{users[name]['id']}@xordice.org:443?encryption=none&security=tls"
                f"&sni=xordice.org&alpn=h2&type=xhttp&host=xordice.org&path=%2Fvpn-xhttp%2F"
                f"&mode=packet-up#xordice-{name}")
        if cmd == "show":
            print(link)
        else:
            import shutil
            if not shutil.which("qrencode"):
                sys.exit("Установи пакет qrencode или используй show")
            subprocess.run(["qrencode", "-t", "ANSIUTF8"], input=link, text=True, check=True)
        return
    elif cmd == "remove":
        del users[name]
    elif cmd == "reset":
        users[name]["id"] = str(uuid.uuid4())
    else:
        users[name]["enabled"] = cmd == "enable"

    runtime.mkdir(exist_ok=True)
    runtime.chmod(0o755)  # Non-root Xray reads only this bind mount. Parent is private.
    if cmd != "init":
        cid = subprocess.check_output(compose + ["ps", "-q", "vpn"], text=True).strip()
    write(db, users, 0o600)
    write(runtime / "config.json", config(users), 0o644)
    if cmd != "init":
        if cid:
            subprocess.run(compose + ["exec", "-T", "vpn", "/usr/local/bin/xray",
                                      "run", "-test", "-config", "/vpn/config.json"], check=True)
            subprocess.run(compose + ["restart", "vpn"], check=True)
        else:
            print("Сохранено. VPN ещё не запущен.")


if __name__ == "__main__":
    main(sys.argv[1:])
