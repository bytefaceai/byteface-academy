# Технические TODO (отложено, вернёмся позже)

## 1. Свой домен вместо bytefaceai.github.io
GitHub Pages, бесплатно, HTTPS от GitHub (Let's Encrypt).

**Вариант А — поддомен (рекомендован):** например `academy.<домен>.ru`
- DNS у регистратора: CNAME `academy` → `bytefaceai.github.io.`
- Репозиторий: Settings → Pages → Custom domain → вписать домен → Save (GitHub сам создаст файл CNAME)
- Подождать 5–15 мин, затем включить «Enforce HTTPS»

**Вариант Б — корневой домен (апекс):**
- Четыре A-записи `@` → 185.199.108.153 / .109.153 / .110.153 / .111.153
- Далее аналогично: Custom domain → Enforce HTTPS

**Что поменять в коде при смене домена (делаю я, ~2 минуты):**
- Сборка gh-pages с `GH_PAGES_BASE=/` вместо `/byteface-academy/` (vite.config.ts: base из env)
- Пересобрать, обновить ветку gh-pages, пуш
- 404.html редирект: segmentsToKeep = 0 для корня (сейчас 1 для подпути)

**Telegram Login Widget:** после смены домена обновить `/setdomain` у @BotFather на новый домен (виджет работает только с привязанным доменом; доступен только один).

## 2. Реальная оплата Tribute
- Нужна ссылка товара «Подписка Lite — 30 дней» из кабинета Tribute → вписать в `.env` как `VITE_TRIBUTE_PAY_URL`
- Полный автомат: бэкенд-вебхук (образец: `payments/server/tribute-webhook.example.mjs`) + перенос состояния с localStorage на сервер
- Комиссия Tribute 10%, выплаты 2 раза в месяц (мин. 3 000 ₽ / 100 €)

## 3. Живая авторизация Telegram
- Нужен юзернейм бота от @BotFather + привязка домена через /setdomain
- Вписать в `.env` как `VITE_TELEGRAM_BOT_NAME`
- Продакшен: проверка подписи hash на бэкенде (сейчас не проверяется — токен нельзя светить в браузере)

## 4. Токен GitHub
- Использован для публикации, нигде не сохранён
- Обновление сайта: правки → сборка → пуш ветки gh-pages (нужен токен с scope `repo`)
- Если токен удалён на github.com/settings/tokens — для следующих обновлений нужен новый

## Боевая ссылка
https://bytefaceai.github.io/byteface-academy/
