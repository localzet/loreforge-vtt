# Выпуск и установка готового образа

Релиз создаётся автоматически только при успешном полном CI на main. Версия задаётся в release.json и package.json. Первый выпуск v0.1.0-beta.1 — prerelease для одной кампании. В GitHub Releases должен существовать тег, а в GHCR — образ с тегом версии и SHA; наличие файлов конфигурации не означает, что публикация уже прошла. Проверяйте CI и digest перед запуском. Образы приватного репозитория не делайте публичными без решения владельца.

Для сервера с Traefik:
```bash
git clone https://github.com/localzet/loreforge-vtt.git
cd loreforge-vtt
git checkout v0.1.0-beta.1
bash scripts/generate-env.sh
# Настройте TRAEFIK_NETWORK, TRAEFIK_ENTRYPOINT, TRAEFIK_CERTRESOLVER и DNS.
# Добавьте LOREFORGE_IMAGE=ghcr.io/localzet/loreforge-vtt:v0.1.0-beta.1 в .env
# Лучше указать проверенный digest из release notes.
docker login ghcr.io
docker compose -f compose.yaml -f compose.image.yaml pull
docker compose -f compose.yaml -f compose.image.yaml up -d --no-build
curl -fsS https://vtt.localzet.com/health
```
Для приватного GHCR используйте аккаунт/токен с правом чтения пакета; пароль вводится в docker login, не вставляется в shell history. Для SurrealDB добавьте -f compose.graph.yaml перед -f compose.image.yaml к обеим командам. Существующий .env не перезаписывайте. Для запуска из исходников используйте TRAEFIK.md. Перед обновлением сделайте backup соответствующего режима, сохраните старый тег/digest и проверьте совместимость схем. Для отката восстановите резервную копию в отдельные тома и используйте прежний образ. Не удаляйте рабочие тома.
