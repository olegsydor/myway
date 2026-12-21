# CP6 · Caddy · release 5180368

Після успішного prepare-alloy.sh запустити на Mac `bash deploy-edge.sh`.
Потрібен sudo на myway-01. Скрипт перевіряє release, активний образ,
початковий Caddyfile, стан API і БД, сторінку та HTTPS. Під release lock
перестворюється лише Caddy. Можливе коротке переривання з’єднань.
Після зміни перевіряються порти, доступ користувача alloy до приватних
метрик, HTML на публічному /metrics, сайт, API й незмінність процесів API та БД.
За збою після початку застосування передбачена спроба відкату.
Якщо SSH обірвався, перевірити реальний стан перед повторним запуском.

## Передача CP5 і наступному релізу

Після CP6 EDGE PASS додати до інвентарю відновлення
/etc/myway/cp6-edge/Caddyfile та /etc/myway/cp6-edge/compose.yml.
Для поточного релізу додавати другий файл до Compose після основного
при перестворенні Caddy. Запуск без нього прибере метрики.
Зміни edge.patch вже у deploy/Caddyfile. Для наступного релізу
звірити адресу Docker bridge і прибрати override після перевірки,
щоб він не перекривав нові зміни. Не підключати overlay до інших релізів.

## Ручний відкат після перевірки, що активний реліз досі 5180368

На сервері від root, коли інший deployment не триває, виконати в підоболонці.

```bash
(
set -eu
exec 9>>/run/lock/myway-release.lock
flock -n 9
cd /opt/myway/current
test "$(cat RELEASE_SHA)" = 5180368da6cb815d9cc5ca8dda1db9054c25b2af
docker compose --project-name myway-prod --env-file /etc/myway/production.env \
  --file docker-compose.prod.yml up -d --no-deps --no-build --pull never --force-recreate caddy
curl --retry 5 --retry-connrefused --resolve mywaygraph.com:443:127.0.0.1 -fsS https://mywaygraph.com/api/health
)
```

Перевірити обидва монітори Better Stack. Відкат вимикає метрики
Caddy. Файли override після ручного відкату залишаються на диску.
