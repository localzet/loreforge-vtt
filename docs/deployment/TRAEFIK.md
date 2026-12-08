# Docker + Traefik — v1.0 release candidate
Пока не stable v1.0: доступны изолированные кампании, индивидуальные аккаунты и приглашения, scoped MCP, отдельный режим экрана. Используйте доверенную группу и тестовые данные. Для новой игры рекомендуется SQLite с проверенным холодным восстановлением; SurrealDB v3.3.5 — опциональное графовое хранилище, холодное восстановление постоянного тома и перенос синтетических данных с v3.2.6 проверены в CI.

## Локальный запуск
Docker Engine + Compose v2, Bash, OpenSSL. Склонируйте репозиторий и выберите опубликованный тег (или main для сборки из исходников).
```bash
bash scripts/generate-env.sh
docker compose -f compose.local.yaml up -d --build
curl -fsS http://localhost:3000/health
```
Откройте http://localhost:3000 в двух независимых браузерных сессиях, GM_TOKEN и PLAYER_TOKEN соответственно. DISPLAY_TOKEN для общего экрана. Секреты в .env с правами 600; не передавайте через URL. При существующем .env генератор не перезаписывает его.

## Traefik
DNS A/AAAA vtt.localzet.com → сервер; Traefik уже установлен, Docker provider включён, entrypoint websecure и ACME resolver letsencrypt настроены. Проверьте имя существующей сети (docker network ls). В .env задайте VTT_DOMAIN, TRAEFIK_NETWORK, TRAEFIK_ENTRYPOINT, TRAEFIK_CERTRESOLVER. Если TLS уже управляется внешним сертификатом, адаптируйте label resolver.
```bash
docker compose config --quiet
docker compose up -d --build
docker compose ps
curl -fsS https://vtt.localzet.com/health
```
Не публикуйте порт 3000 наружу. Traefik маршрутизирует HTTP, WebSocket и MCP через единый origin. Не добавляйте Basic Auth на /mcp поверх bearer-токена. Не включайте буферизацию потоков.
Ротация секрета: изменить .env, пересоздать контейнер; старые сокеты отключатся. MCP-токен не подходит для входа в игровой UI. Публичный доступ и реальные данные пока не рекомендуются. Включайте туман войны до входа игроков: уже отправленные сведения невозможно забрать назад.

## SurrealDB
Задайте независимый SURREAL_PASS в .env.
```bash
docker compose -f compose.yaml -f compose.graph.yaml up -d --build
```
Это отдельное хранилище, существующий SQLite автоматически не переносится. БД не публикует порт 8000, находится во внутренней сети; root credential временный для preview. В CI проверяются настоящие native graph edges и транзакции. Не смешивайте SQLite и SurrealDB при обновлении.

## Резервное копирование
Скрипт делает холодный backup, останавливает выбранные сервисы, сохраняет все /data (SQLite с WAL/SHM, compendium и при graph весь SurrealDB volume), считает SHA256 и запускает сервисы обратно. В каталоге backup содержится секретный лор; храните его зашифрованным вне сервера. .env сохраните отдельно в защищённом менеджере секретов.
```bash
bash scripts/backup.sh local
bash scripts/backup.sh proxy
bash scripts/backup.sh graph
```
Выберите ровно один режим, соответствующий запущенному Compose. Не используйте down -v. Не копируйте активную БД.

Восстановление только в новые, отсутствующие Docker volumes:
```bash
bash scripts/restore.sh ./backups/<backup-dir> loreforge-restored-app
# Для graph:
bash scripts/restore.sh ./backups/<backup-dir> loreforge-restored-app loreforge-restored-graph
```
Затем создайте отдельный Compose override, укажите новые тома как external (name: loreforge-restored-app для loreforge-data, name: loreforge-restored-graph для surreal-data), отдельный проект, домен/порт и секреты. Сначала проверьте открытие сцен, чарников, графа и MCP. Версия SurrealDB должна соответствовать версии backup. Только после проверки переключайте рабочую конфигурацию; старые тома сохраняйте для отката. Скрипты — операторские утилиты, не полноценное production disaster recovery.

## Подготовка игроков и карт
Для ближайшей игры используйте [инструкцию SESSION_SETUP.md](../guides/SESSION_SETUP.md). Существующий .env не перезаписывайте генератором; добавьте PLAYER_TOKENS_JSON вручную и пересоздайте контейнер. Новые фоновые карты и их плитки сохраняются в /data/assets и включаются в backup.

## Версионированные образы
Если CI опубликовал prerelease, используйте [RELEASES.md](RELEASES.md) для установки готового образа GHCR. Не используйте непроверенный latest.

## Обновление SurrealDB с v3.2.6 на v3.3.5
Для ранее развёрнутого graph-хранилища сначала сделайте холодную резервную копию **на прежней версии приложения и БД**. Восстановите её в новые тома и проверьте новую версию в отдельном проекте, прежде чем переключать рабочий сервис. Сохраните исходные тома и старый образ: нельзя запускать старую БД поверх тома, уже открытого новой версией. Не переключайте SQLite на graph без явной миграции. Тест CI проверяет синтетические данные и не заменяет проверку копии вашей кампании.

## Проверка работающего сервера без изменения кампании
Node.js 22+ на доверенной машине оператора. Экспортируйте четыре независимых ключа выбранной кампании (GM_TOKEN, PLAYER_TOKEN, DISPLAY_TOKEN, LOREFORGE_MCP_TOKEN) безопасным способом, не копируйте их в историю shell. Затем:
```bash
VTT_PREFLIGHT_URL=https://vtt.localzet.com node scripts/preflight.mjs
```
Для другой кампании укажите VTT_PREFLIGHT_CAMPAIGN. Скрипт проверяет HTTPS (без отключения проверки сертификата), заголовки, разделение ролей, проекции и read-only MCP. Не выводит ключи или данные кампании, не создаёт сущностей. Для localhost разрешён явный VTT_PREFLIGHT_LOCAL=yes, только для тестов. Результат не заменяет проверку реального клиента Codex, WebSocket через Traefik и резервного копирования на целевом сервере.
