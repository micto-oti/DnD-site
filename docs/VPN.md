# Личный VPN на xordice.org

Домашний сервер работает с обычным ./deploy.sh без VPN.
Полное обновление на VPS после доставки этих файлов — `./deploy.sh --https --vpn`.
Оно включает стандартные миграции приложения. Для изменения ключей полный деплой не нужен.
Нужны Python 3 и доступ к Docker. Для QR нужен qrencode. Выполняй команды от одного пользователя.

Для уже запущенного HTTPS можно подключить только VPN и пересоздать Nginx
без изменения backend, Certbot и базы. В Bash из корня проекта выполни

```bash
app=(docker compose -f compose.app.yml -f compose.https.yml -f compose.vpn.yml)
./vpn.sh init &&
  "${app[@]}" run --rm --no-deps -T vpn run -test -config /vpn/config.json &&
  "${app[@]}" up -d --no-deps --wait vpn client
```

Первый запуск создаёт пустой список. Добавь пользователя один раз.
На VPS до объединения веток управляй из ~/xordice-vpn-deploy, где micto уже создан.
После обновления проекта на VPS используй команды из корня проекта.
Оба каталога используют одно хранилище ../xordice-vpn. Не запускай старый deploy.sh без поддержки VPN.

```bash
./vpn.sh list
./vpn.sh add NAME
./vpn.sh show NAME
./vpn.sh qr NAME
./vpn.sh disable NAME
./vpn.sh enable NAME
./vpn.sh reset NAME
./vpn.sh remove NAME
```

Импортируй ссылку или QR в клиент с поддержкой VLESS XHTTP packet-up и TLS.
Один ключ можно использовать на нескольких устройствах. Ссылка и QR дают полный
доступ, не публикуй их. reset заменяет ключ на всех устройствах этого пользователя.
Изменение списка кратко прерывает все VPN-сессии. При ошибке перезапуска проверь
контейнер, старый ключ может оставаться активным.

Храни users.json и runtime в закрытом каталоге ../xordice-vpn вне Git.
Путь /vpn-xhttp/ зарезервирован в Nginx. Аутентификация выполняется по UUID.
Порт Xray не публикуется. При смене VPS обнови исключение публичного IP в docker/vpn.py.
Правила блокируют частные адреса и некоторые служебные порты, включая PostgreSQL.
Для отключения останови VPN и верни базовый HTTPS-клиент.

```bash
"${app[@]}" stop vpn
docker compose -f compose.app.yml -f compose.https.yml up -d --no-deps client
```
