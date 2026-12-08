# Выпуск и установка готового образа

Релиз создаётся автоматически только при успешном полном CI, проверках обновления с шести предыдущих опубликованных версий на двух хранилищах, нагрузочных проверках обеих БД и аудите production-зависимостей на точном коммите main; перед публикацией проверяется точный образ Trivy на HIGH/CRITICAL CVE. Версия задаётся в release.json и package.json. v1.0.0-rc.2 — кандидат стабильной серии, не стабильный релиз. Используйте только опубликованный тег и проверенный образ; стабильный релиз требует дополнительных проверок. В GitHub Releases должен существовать тег, а в GHCR — образ с тегом версии и SHA; наличие файлов конфигурации не означает, что публикация уже прошла. Проверяйте CI и digest перед запуском. Если rc.2 ещё не опубликована, оставайтесь на последней опубликованной версии; не считайте запись в release.json готовым релизом. Для новой игры SQLite проще в эксплуатации (без compose.graph.yaml). Для SurrealDB в CI проверено холодное восстановление v3.3.5 и перенос с v3.2.6; проверьте свою резервную копию отдельно. Не переключайте backend существующей кампании. Образы приватного репозитория не делайте публичными без решения владельца.

Для сервера с Traefik:
```bash
git clone https://github.com/localzet/loreforge-vtt.git
cd loreforge-vtt
git checkout v1.0.0-rc.2
bash scripts/generate-env.sh
# Настройте TRAEFIK_NETWORK, TRAEFIK_ENTRYPOINT, TRAEFIK_CERTRESOLVER и DNS.
# Добавьте LOREFORGE_IMAGE=ghcr.io/localzet/loreforge-vtt:v1.0.0-rc.2 в .env
# Лучше указать проверенный digest из release notes.
docker login ghcr.io
docker compose -f compose.yaml -f compose.image.yaml pull
docker compose -f compose.yaml -f compose.image.yaml up -d --no-build
curl -fsS https://vtt.localzet.com/health
```
Для приватного GHCR используйте аккаунт/токен с правом чтения пакета; пароль вводится в docker login, не вставляется в shell history. Для SurrealDB добавьте -f compose.graph.yaml перед -f compose.image.yaml к обеим командам. Существующий .env не перезаписывайте. Для запуска из исходников используйте TRAEFIK.md. Перед обновлением сделайте backup соответствующего режима, сохраните старый тег/digest и проверьте совместимость схем. Для отката восстановите резервную копию в отдельные тома и используйте прежний образ. Не удаляйте рабочие тома.

## Установка из архива Docker (если GHCR недоступен)

GitHub prerelease содержит готовый архив для linux/amd64 и SHA256SUMS. Скачайте оба файла из Releases (для приватного репозитория понадобится авторизованный доступ). На сервере в каталоге с ними:
```bash
sha256sum -c SHA256SUMS
docker load -i loreforge-v1.0.0-rc.2-linux-amd64.tar.gz
```
В .env укажите LOREFORGE_IMAGE=ghcr.io/localzet/loreforge-vtt:v1.0.0-rc.2. Имя образа локальное; доступ к GHCR не требуется. Запуск с SurrealDB:
```bash
docker compose -f compose.yaml -f compose.graph.yaml -f compose.image.yaml up -d --no-build --pull never
curl -fsS https://vtt.localzet.com/health
```
Перед запуском предварительно получите образ БД: `docker pull surrealdb/surrealdb:v3.3.5`. Для SQLite пропустите compose.graph.yaml. Для архива не используйте compose pull. На arm64 собирайте из исходников до появления multi-arch выпуска. Не считайте GHCR доступным, если в release notes указана ошибка публикации. Архив содержит приложение, не данные вашей кампании.

Для новой игры предпочтителен SQLite: в синтетическом испытании 16 игроков p95 подтверждения команды составил 381 мс против 3780 мс на SurrealDB. Это не гарантия задержек на вашем оборудовании. Не меняйте backend существующей кампании. Перед игрой выполните [preflight и живую проверку](TRAEFIK.md).

RC.2 исправляет интерфейс входа и игрового стола. При обновлении с RC.1 сначала сохраните резервную копию и существующий `.env`, измените только тег/digest `LOREFORGE_IMAGE` на опубликованный RC.2, затем `docker compose -f compose.yaml -f compose.image.yaml pull` и `docker compose -f compose.yaml -f compose.image.yaml up -d --no-build`. Для graph добавьте его compose-файл. Не используйте `down -v`. Не обновляйтесь до фактической публикации и визуальной проверки.
