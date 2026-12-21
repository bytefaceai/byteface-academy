# ByteFace Academy — полная инструкция по проекту

Обучающая платформа с личным кабинетом, голосовым агентом, Telegram-авторизацией и приёмом платежей.

- **Сайт:** https://bytefaceai.github.io/byteface-academy/
- **API (воркер):** https://bfa-api.byteface.workers.dev/
- **Бот:** @Bytefacegg_bot
- **Репозиторий:** https://github.com/bytefaceai/byteface-academy (публичный — секретов в коде нет!)

---

## 1. Что внутри

| Раздел | Описание |
|---|---|
| Академия | Направления обучения, модули, уроки с видео. Редактируется из админки. |
| Личный кабинет (главная) | Приветствие, синхронизация, быстрые задачи. |
| Первичная настройка | Пятиступенчатый онбординг: средний доход, спорт, лекарства, изучение языка; создаёт привычки и события на четыре недели. |
| Трекер привычек | Шаблоны, срок и недельная цель, количественный прогресс, дневник, серии, челленджи, награды и Health/CSV-импорт. |
| Планер | Календарь по типу Apple Calendar: события, перетаскивание мышью, шаблоны (рабочий график с дневными/ночными сменами, покупки и т.д.), планирование недели/месяца. |
| Финансы | Доходы/расходы, счета и капитал, операции, объединённые категории и лимиты, цветная диаграмма расходов, подписки, цели, долги, импорт и отчёты. |
| Цели на год | Годовые цели с шаблонами. |
| Голосовой агент | До 7 задач за диктовку: траты, доходы, события, привычки и цели. Понимает суммы вроде «73 с половиной тысячи», склеенные фразы и нормализует названия событий. Офлайн Vosk + движок правил на Worker. |
| Админка | Пользователи (сортировки, подписки), направления, уроки, тарифы, платежи, выручка. Доступ по `ADMIN_TOKEN`. |

## 2. Структура репозитория

```
app/                    ← корень репозитория
├── src/                ← React + TypeScript + Vite + Tailwind
│   ├── pages/          ← страницы (Home, Tracker, Planner, Finance, Goals,
│   │                     Admin*, Lesson, Direction, Login, Subscription…)
│   ├── components/     ← VoiceAgent, Onboarding, SyncPanel, PayDialog…
│   ├── store/          ← AppStore и PersonalStore: состояние, локальные данные, синхронизация
│   └── lib/            ← api.ts, categories.ts, dates.ts, personal.ts и другие helpers
├── public/models/      ← Vosk-модель офлайн-распознавания (vosk-model-small-ru.tar.gz, ~46 МБ)
├── api/                ← Cloudflare Worker (backend, чистый JS без сборки)
│   ├── worker.js       ← авторизация, синхронизация, голосовой движок, Tribute, бот
│   ├── deploy-api.mjs  ← деплой Worker, сохранение серверных секретов и привязки KV
│   ├── check-api.mjs   ← production smoke + подписанные CRUD/webhook-проверки
│   ├── voice-regression.mjs ← детерминированные примеры + генерация voice-test.mjs
│   ├── security-test.mjs ← локальные регрессионные проверки безопасности
│   ├── fuzz.mjs        ← фуззинг голосового движка (3 круга по N фраз)
│   ├── config.example.mjs ← шаблон необязательных локальных секретов
│   └── wrangler.toml   ← метаданные Worker (стандартный деплой идёт через Cloudflare API)
└── README.md           ← эта инструкция
```

## 3. Перенос на новый компьютер

### Требования

- Git и Node.js 22+ с npm (нужны встроенные `fetch`, `FormData`, `Blob`).
- На Windows команды ниже удобно выполнять в Git Bash.
- Для сайта и локальных тестов секреты не нужны. Для push нужен GitHub-аккаунт `bytefaceai` с правом записи.

### Установка и запуск

```bash
git clone https://github.com/bytefaceai/byteface-academy.git
cd byteface-academy
npm ci
npm run dev        # http://localhost:5173
```

Проверка свежей копии:

```bash
npm run build:pages
npm run test:voice
cd api
node security-test.mjs
node fuzz.mjs 150
node check-api.mjs  # без секретов выполнит публичные smoke-проверки
```

`voice-regression.mjs` сам создаёт игнорируемый `api/voice-test.mjs`; вручную собирать его через `awk` больше не нужно.

### Локальные секреты — только при необходимости

Для обновления кода Worker достаточно одноразового `CF_API_TOKEN` (см. §7), файл создавать не обязательно. Если нужны полные подписанные тесты или обновление серверных секретов:

```bash
cp api/config.example.mjs api/config.local.mjs
# Windows CMD: copy api\config.example.mjs api\config.local.mjs
# Заполнить значения из раздела 4 локально.
```

`api/config.local.mjs`, `.env`, `node_modules`, `dist`, `api/voice-test.mjs` и личные данные браузера в Git не попадают. Переносить секреты следует через менеджер паролей, а не через репозиторий, чат или скриншоты.

### Доступ к GitHub

Не сохраняй токен в URL репозитория и не используй `credential.helper store`. Рекомендуется Git Credential Manager (`git config credential.helper manager`) или `gh auth login`. Автор коммитов на новом устройстве:

```bash
git config user.name "ByteFace Academy"
git config user.email "dev@byteface.academy"
```

Подробные правила для агента — в `AGENTS.md`.

## 4. Секреты (api/config.local.mjs)

| Поле | Что это | Где взять |
|---|---|---|
| `TOKEN` | Cloudflare API token с правом Workers:Edit; вместо файла можно использовать временный `CF_API_TOKEN` | dash.cloudflare.com → My Profile → API Tokens |
| `BOT_TOKEN` | Токен Telegram-бота | @BotFather → /token |
| `WEBHOOK_SECRET` | Случайная строка для URL вебхука бота | любая, например `openssl rand -hex 12` |
| `ADMIN_TOKEN` | Токен админки | придумай сам |
| `TRB_SECRET` | Секретный путь вебхука Tribute | задаётся при подключении Tribute (вида `trbwh_...`) |
| `TRB_API_KEY` | API-ключ Tribute | bot.tribute.app — нужен для проверки платежей по API |
| `AI_API_KEY` / `AI_API_BASE` / `AI_MODEL` | OpenAI-совместимый ИИ (необязательно) | Groq/Mistral и т.п. Без него агент работает на встроенном движке правил |

Пустые локальные поля при деплое означают «оставить серверное значение без изменений», а не «очистить секрет». `deploy-api.mjs` сначала читает имена действующих серверных секретов и восстанавливает их привязки после загрузки кода. Сами значения серверных секретов обратно не скачиваются.

## 5. Архитектура

```
Телефон/браузер (React SPA на GitHub Pages)
   │  Telegram WebApp-авторизация (hash подпись)
   │  REST
   ▼
Cloudflare Worker (api/worker.js) ── KV «BFA» (ключи синхронизации, настройки)
   │
   ├── Telegram Bot API (вход через мини-апп, уведомления)
   └── Tribute (подписки/разовые платежи, webhook)
```

### Эндпоинты воркера

| Метод/путь | Назначение |
|---|---|
| `POST /api/verify` | Проверка подписи Telegram Login Widget или Mini App → проверенный профиль |
| `POST /api/key` | Та же проверка → выдача ключа синхронизации (id пользователя в KV) |
| `GET/POST/DELETE /api/tx` | Финансовые операции; ключ передаётся как `Authorization: Bearer <key>` |
| `POST /api/ai` | Голосовой агент: Bearer key + `{text}` → `{transactions, events, habits, goals}` |
| `GET /api/users` | Реестр пользователей только с заголовком `X-Admin-Token: ADMIN_TOKEN` |
| `POST /webhook/<WEBHOOK_SECRET>` | Вебхук Telegram-бота |
| `POST /webhook/tribute/<TRB_SECRET>` | Вебхук Tribute (оплата/возврат) |

### Ключи локального хранилища (localStorage)

`bfa-state-v2` (профиль/настройки), `bfa-finance-v1`, `bfa-budgets-v1`, `bfa-fin-goal-v1`, `bfa-events-v1`, `bfa-habits-v1`, `bfa-habit-log-v1`, `bfa-goals-v1`, `bfa-achievements-v1`, `bfa-worker-sync-v1` (ключ синхронизации), `bfa-stt-mode-v1` (режим распознавания). При наличии ключа синхронизации данные уходят в KV и подтягиваются на любом устройстве.

## 6. Деплой сайта (GitHub Pages)

```bash
npm run build:pages    # = tsc --noEmit && vite build (база /byteface-academy/, бот Bytefacegg_bot)
```

Если скрипта нет, вручную:

```bash
npx tsc --noEmit
MSYS_NO_PATHCONV=1 GH_PAGES_BASE=/byteface-academy/ VITE_TELEGRAM_BOT_NAME=Bytefacegg_bot npx vite build
```

Публикация через отдельный worktree на ветке `gh-pages` (Git Bash, из корня проекта):

```bash
git pull --ff-only origin main
git add -A && git commit -m "..." && git push origin main
git fetch origin gh-pages
git worktree add --detach ../ghp-tmp origin/gh-pages
rm -rf ../ghp-tmp/* && cp -r dist/. ../ghp-tmp/
git -C ../ghp-tmp add -A
git -C ../ghp-tmp commit -m "Deploy site $(git rev-parse --short HEAD)"
git -C ../ghp-tmp push origin HEAD:gh-pages
git worktree remove ../ghp-tmp --force
```

Не удаляй и не перезаписывай `main`/`gh-pages` через force-push. Если удалённая ветка успела измениться, сначала интегрируй её изменения и повтори сборку.

Сборка появится на сайте через ~1 минуту. Проверка хэша:

```bash
curl -s https://bytefaceai.github.io/byteface-academy/ | grep -o 'index-[^"]*\.js'
ls dist/assets/index-*.js | xargs -n1 basename   # должны совпасть
```

## 7. Деплой воркера

### Безопасно, без сохранения Cloudflare-ключа в файл

В Git Bash из каталога `api`:

```bash
read -rsp "Cloudflare API token: " CF_API_TOKEN; echo
export CF_API_TOKEN
node deploy-api.mjs
unset CF_API_TOKEN
```

Ключ вводится скрыто, не попадает в командную строку, `config.local.mjs` или Git. Альтернатива для постоянной локальной работы — заполнить `TOKEN` в игнорируемом `api/config.local.mjs` и выполнить `node deploy-api.mjs`.

Скрипт:

1. читает имена существующих серверных секретов;
2. загружает `worker.js`;
3. обновляет только те секреты, для которых локально заданы непустые значения;
4. **восстанавливает KV и все прежние secret-привязки**.

Успешный результат: `deploy: 200 OK`, `settings (kv binding): 200 OK`; для пустых локальных полей печатается `secret ...: unchanged`.

> НИКОГДА не перенаправляй вывод деплоя в pipe (`| head`) — SIGPIPE может остановить скрипт до восстановления KV-привязок.

Production-проверка:

```bash
cd api && node check-api.mjs
```

Без `config.local.mjs` выполняются 5 публичных проверок: root, отказ поддельной подписи, закрытый реестр, обязательный Bearer-ключ и 404. Подписанные CRUD/webhook-тесты будут пропущены, пока локально не заданы `BOT_TOKEN` и `WEBHOOK_SECRET`.

## 8. Telegram

1. **Бот:** @BotFather → создать бота → токен в `BOT_TOKEN`.
2. **Мини-апп:** @BotFather → Bot Settings → Menu Button → Configure → URL `https://bytefaceai.github.io/byteface-academy/?v=8`. Вход в один клик из бота.
3. **Вебхook воркера:** `https://bfa-api.byteface.workers.dev/webhook/<WEBHOOK_SECRET>` (ставится деплоем; см. конец вывода `deploy-api.mjs`).
4. **Авторизация на сайте:** Telegram Login Widget → `tg` payload (id, first_name, username, auth_date, hash). Подпись: `hash = HMAC-SHA256(key = SHA256(BOT_TOKEN), msg = поля-сортированные-по-ключу, соединённые через \n)`. Проверяется в `/api/verify`. Там же берутся username, имя и аватар (`https://t.me/i/userpic/320/{username}.jpg`).
5. **Права:** агент работает от имени пользователя (ключ синхронизации), админских прав у него нет.

## 9. Голосовой агент

### Как работает
1. Клиент записывает голос → распознавание: **Vosk офлайн** (модель `public/models/vosk-model-small-ru.tar.gz`, переключатель в панели агента) — ключи и сеть не нужны.
2. Текст уходит на `POST /api/ai` с заголовком `Authorization: Bearer <key>`.
3. **Движок правил** (`parseVoiceNote` в `api/worker.js`, секция «Голосовой агент») разбирает текст на до 7 задач: транзакции, события, привычки, цели.
4. Клиент показывает превью (можно править сумму/категорию/комментарий, снять галочки) → применение в ЛК + синхронизация.

### Правила движка (кратко)
- Мусорные слова вычищаются (`FILLER`); даты фактов не в будущее (кламп к сегодня), события планируются на будущее.
- Суммы: цифры + множители («15к», «1,5к», «тысяч»), словесные составные («тысяча пятьсот тридцать восемь»), сленг («сотка», «полтинник»). Время («в семь утра») никогда не считается суммой.
- Склейки без запятых режутся эвристиками (`deepSplit`): по денежным глаголам, вторым ключевым словам и времёнам; слова-даты «доносятся» в нужную часть.
- События: ключевые слова (`EVENT_KEYWORDS`: встреча, тренировка, обед/ужин/завтрак, стоматолог, созвон, кино…), времена цифрами и словами, дни недели.
- Привычки: `HABIT_RULES` (шаблоны совпадений → названия привычек).
- Комментарий: хвост после «коммент/комментарий/заметка/пометка» → `note`.

### Тестирование

Из корня и затем из `api`:

```bash
npm run test:voice       # 9 детерминированных сценариев; сам генерирует api/voice-test.mjs
cd api
node security-test.mjs  # локальные проверки безопасности Worker
node fuzz.mjs 150       # 3 круга по 150 фраз, до 7 задач в каждой; ожидается 0 провалов
node check-api.mjs      # production smoke после деплоя
```

`fuzz.mjs` использует локальную календарную дату (не UTC), поэтому корректно работает около полуночи и в разных часовых поясах. При любом провале завершается с ненулевым кодом.

### Как добавить привычку/событие
- Привычка: добавь правило в `HABIT_RULES` (регулярка → `name`), затем прогони `fuzz.mjs`.
- Ключевое слово события: добавь корень в `EVENT_KEYWORDS` (без `/g` — копия `EVENT_KEYWORDS_G` соберётся сама).

## 10. Платежи (Tribute)

1. Подключение: bot.tribute.app → продукт привязан к каналу/группе, цена (например 100 ₽/мес).
2. Вебхук в Tribute: `https://bfa-api.byteface.workers.dev/webhook/tribute/<TRB_SECRET>` (полный URL печатает деплой).
3. События `new_digital_product` / `digital_product_refunded` → подписка пользователя вкл/выкл (по `telegram_id` покупателя).
4. Комиссия: тест показал ~12 ₽ сервисного сбора сверх цены при оплате через СБП.
5. Покупатель видит получателя по данным карты/сбп в Tribute, скрыть имя нельзя.

## 11. Админка

- URL: `/admin` на сайте; доступ по `ADMIN_TOKEN` (вводится на странице логина админки).
- Данные: пользователи (дата регистрации, подписка, сортировки), направления/уроки/модули (редактор), тарифы, платежи, выручка за сутки.
- API Worker для админки: `GET /api/users` и др. с заголовком `X-Admin-Token: ADMIN_TOKEN`.

## 12. Домен

- Рабочий URL сейчас: GitHub Pages (см. шапку). Кастомный домен `byteface.online` докупался отдельно; привязка — через DNS (CNAME на `bytefaceai.github.io`) + настройка в Settings → Pages. До завершения настройки DNS сайт доступен по URL GitHub Pages.

## 13. Частые операции — шпаргалка

| Задача | Команда |
|---|---|
| Правка сайта | `npm run dev` → изменения → `tsc --noEmit` → build → коммит main → worktree gh-pages → push |
| Правка агента (только клиент) | как выше, воркер не трогать |
| Правка движка агента | `api/worker.js` → `npm run test:voice` → `security-test.mjs` → `fuzz.mjs` (0 провалов) → `node deploy-api.mjs` |
| Новый секрет | добавить в `config.local.mjs` + в `deploy-api.mjs` (массив `secrets`) |
| Проверка после деплоя | совпадение `index-*.js` на сайте и в `dist` + `node check-api.mjs` |
| Перенос проекта | `git clone` → `npm ci` → `npm run build:pages` → тесты; секреты переносить отдельно |
| Добавить привычку | `HABIT_RULES` в `worker.js` → fuzz → деплой |

## 14. Известные ограничения

- Две суммы под одним глаголом («потратил на такси 1538, сотку на метро» без запятой) — берётся первая.
- Лимит — 7 задач на одну диктовку.
- Офлайн-модель Vosk маленькая — качество распознавания ниже облачных STT; текст можно поправить в превью перед применением.
- GitHub Pages — только статика: вся логика на воркере, данные в KV.

---

*Последнее обновление инструкции: 2026-12-22. Добавлены онбординг, сроки привычек, объединённые финансовые категории, безопасный деплой без сохранения Cloudflare-ключа и кроссплатформенные тесты.*
