# Docker + Traefik — foundation preview
НЕ production-ready: одна кампания, один мастер, один удалённый игрок, один read-only экран. Хранилище SQLite временное; полноценная графовая БД, аккаунты, ACL и физические кубики в разработке. Не загружайте реальные кампании до проверки сборки, безопасности и восстановления.

## Запуск локально
Node 22.13+ / Docker Compose v2. Склонируйте ветку foundation/architecture, скопируйте .env.example в .env, сгенерируйте четыре независимых секрета (openssl rand -hex 32), впишите значения и chmod 600 .env.
```bash
docker compose -f compose.local.yaml up -d --build
curl -fsS http://localhost:3000/health
```
Откройте http://localhost:3000 в двух браузерах, используйте GM_TOKEN и PLAYER_TOKEN соответственно. DISPLAY_TOKEN для общего экрана. Токены не передавайте через URL.

## Traefik
DNS A/AAAA vtt.localzet.com → сервер; Traefik уже установлен, Docker provider включён, entrypoint websecure и ACME resolver letsencrypt настроены. Проверьте имя существующей сети (docker network ls). В .env задайте VTT_DOMAIN, TRAEFIK_NETWORK, TRAEFIK_ENTRYPOINT, TRAEFIK_CERTRESOLVER. Если TLS уже управляется внешним сертификатом, адаптируйте label resolver.
```bash
docker compose config --quiet
docker compose up -d --build
docker compose ps
curl -fsS https://vtt.localzet.com/health
```
Не публикуйте порт 3000 наружу. Traefik маршрутизирует HTTP, WebSocket и MCP через единый origin. Не добавляйте Basic Auth на /mcp поверх bearer-токена. Не включайте буферизацию потоков.
Compose создаёт named volume. Для обновлений сначала остановите приложение и сохраните весь том (SQLite вместе с WAL/SHM), затем запустите снова. Не используйте down -v. Проверяйте восстановление на отдельном тестовом томе; храните архивы вне сервера. Не делайте прямую копию активной SQLite без согласованного snapshot/backup API.
Ротация секрета: изменить .env, пересоздать контейнер; старые сокеты отключатся. MCP-токен не подходит для входа в игровой UI. Публичный доступ и реальные данные пока не рекомендуются.

## Экспериментальный SurrealDB
Задайте независимый SURREAL_PASS в .env. Только после прохождения CI с native graph integration: `docker compose -f compose.yaml -f compose.graph.yaml up -d --build`. Это отдельное пустое хранилище, существующий SQLite автоматически не переносится. Для остановки/backup/restore используйте оба файла Compose и отдельный том surreal-data. Не публикуйте порт 8000 и не подключайте Traefik к внутренней сети БД. Пока только preview.
