# Выпуск и установка готового образа

Релиз создаётся автоматически только при успешном полном CI, проверках обновления с четырёх предыдущих опубликованных версий на двух хранилищах и аудите production-зависимостей на точном коммите main; перед публикацией проверяется точный образ Trivy на HIGH/CRITICAL CVE. Версия задаётся в release.json и package.json. v0.2.0-beta.5 — prerelease с несколькими изолированными кампаниями. Используйте только опубликованный тег и проверенный образ; стабильный релиз требует дополнительных проверок. В GitHub Releases должен существовать тег, а в GHCR — образ с тегом версии и SHA; наличие файлов конфигурации не означает, что публикация уже прошла. Проверяйте CI и digest перед запуском. Если beta.5 ещё не опубликована, оставайтесь на последней опубликованной версии; не считайте запись в release.json готовым релизом. Для новой игры SQLite проще в эксплуатации (без compose.graph.yaml). Для SurrealDB в CI проверено холодное восстановление v3.3.5 и перенос с v3.2.6; проверьте свою резервную копию отдельно. Не переключайте backend существующей кампании. Образы приватного репозитория не делайте публичными без решения владельца.

Для сервера с Traefik:
```bash
git clone https://github.com/localzet/loreforge-vtt.git
cd loreforge-vtt
git checkout v0.2.0-beta.5
bash scripts/generate-env.sh
# Настройте TRAEFIK_NETWORK, TRAEFIK_ENTRYPOINT, TRAEFIK_CERTRESOLVER и DNS.
# Добавьте LOREFORGE_IMAGE=ghcr.io/localzet/loreforge-vtt:v0.2.0-beta.5 в .env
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
docker load -i loreforge-v0.2.0-beta.5-linux-amd64.tar.gz
```
В .env укажите LOREFORGE_IMAGE=ghcr.io/localzet/loreforge-vtt:v0.2.0-beta.5. Имя образа локальное; доступ к GHCR не требуется. Запуск с SurrealDB:
```bash
docker compose -f compose.yaml -f compose.graph.yaml -f compose.image.yaml up -d --no-build --pull never
curl -fsS https://vtt.localzet.com/health
```
Перед запуском предварительно получите образ БД: `docker pull surrealdb/surrealdb:v3.3.5`. Для SQLite пропустите compose.graph.yaml. Для архива не используйте compose pull. На arm64 собирайте из исходников до появления multi-arch выпуска. Не считайте GHCR доступным, если в release notes указана ошибка публикации. Архив содержит приложение, не данные вашей кампании.
