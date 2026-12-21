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
| Трекер привычек | Гибкие привычки + шаблоны (год без алкоголя/никотина, спорт, вода, БАДы). |
| Планер | Календарь по типу Apple Calendar: события, перетаскивание мышью, шаблоны (рабочий график с дневными/ночными сменами, покупки и т.д.), планирование недели/месяца. |
| Финансы | Доходы/расходы, бюджеты, ближайшая финансовая цель (не удаляется до достижения). |
| Цели на год | Годовые цели с шаблонами. |
| Голосовой агент | Диктуешь голосом — он ставит траты, доходы, события, привычки, цели (до 7 задач за раз). Офлайн-распознавание Vosk + движок правил на воркере. |
| Админка | Пользователи (сортировки, подписки), направления, уроки, тарифы, платежи, выручка. Доступ по `ADMIN_TOKEN`. |

## 2. Структура репозитория

```
app/                    ← корень репозитория
├── src/                ← React + TypeScript + Vite + Tailwind
│   ├── pages/          ← страницы (Home, Tracker, Planner, Finance, Goals,
│   │                     Admin*, Lesson, Direction, Login, Subscription…)
│   ├── components/     ← VoiceAgent, SyncPanel, Snowfall, PayDialog…
│   └── lib/            ← api.ts (типы, вызовы воркера), хранилище
├── public/models/      ← Vosk-модель офлайн-распознавания (vosk-model-small-ru, ~46 МБ)
├── api/                ← Cloudflare Worker (backend, чистый JS без сборки)
│   ├── worker.js       ← весь бэкенд: авторизация, синхронизация, голосовой движок, Tribute, бот
│   ├── deploy-api.mjs  ← деплой воркера + секреты + привязки KV
│   ├── check-api.mjs   ← сквозной тест воркера на проде
│   ├── fuzz.mjs        ← фуззинг голосового движка (3 круга по N фраз)
│   ├── config.example.mjs ← шаблон секретов (заполнить и переименовать в config.local.mjs)
│   └── wrangler.toml   ← метаданные воркера (для wrangler CLI, деплой идёт через API)
└── README.md           ← эта инструкция
```

## 3. Перенос на новый компьютер

```bash
git clone https://github.com/bytefaceai/byteface-academy.git
cd byteface-academy
npm install
```

Создай секреты воркера:

```bash
cp api/config.example.mjs api/config.local.mjs
# открой api/config.local.mjs и впиши значения (раздел 4)
```

Запуск локально:

```bash
npm run dev        # http://localhost:5173
```

> Репозиторий публичный, поэтому `api/config.local.mjs` в `.gitignore` — свои токены вручную перенеси (через парольный менеджер/флешку, не через git).

## 4. Секреты (api/config.local.mjs)

| Поле | Что это | Где взять |
|---|---|---|
| `TOKEN` | Cloudflare API token с правом Workers:Edit | dash.cloudflare.com → My Profile → API Tokens |
| `BOT_TOKEN` | Токен Telegram-бота | @BotFather → /token |
| `WEBHOOK_SECRET` | Случайная строка для URL вебхука бота | любая, например `openssl rand -hex 12` |
| `ADMIN_TOKEN` | Токен админки | придумай сам |
| `TRB_SECRET` | Секретный путь вебхука Tribute | задаётся при подключении Tribute (вида `trbwh_...`) |
| `TRB_API_KEY` | API-ключ Tribute | bot.tribute.app — нужен для проверки платежей по API |
| `AI_API_KEY` / `AI_API_BASE` / `AI_MODEL` | OpenAI-совместимый ИИ (необязательно) | Groq/Mistral и т.п. Без него агент работает на встроенном движке правил |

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

Публикация через отдельный worktree на ветке `gh-pages`:

```bash
git add -A && git commit -m "..." && git push origin main
git worktree add ../ghp-tmp gh-pages
rm -rf ../ghp-tmp/* && cp -r dist/* ../ghp-tmp/
cd ../ghp-tmp && git add -A && git commit -m "deploy" && git push origin gh-pages
cd - && git worktree remove ../ghp-tmp --force
```

Сборка появится на сайте через ~1 минуту. Проверка хэша:

```bash
curl -s https://bytefaceai.github.io/byteface-academy/ | grep -o 'index-[^"]*\.js'
ls dist/assets/index-*.js | xargs -n1 basename   # должны совпасть
```

## 7. Деплой воркера

```bash
cd api && node deploy-api.mjs
```

Скрипт: загружает `worker.js` → выставляет секреты → **восстанавливает привязку KV** (важно: загрузка кода сбрасывает биндинги, скрипт это чинит). Должно напечатать `deploy: 200 OK` и все `secret ... OK`.

> НИКОГДА не перенаправляй вывод деплоя в pipe (`| head`) — SIGPIPE убивает скрипт до восстановления KV-привязок.

Сквозной тест воркера на проде:

```bash
cd api && node check-api.mjs
```

## 8. Telegram

1. **Бот:** @BotFather → создать бота → токен в `BOT_TOKEN`.
2. **Мини-апп:** @BotFather → Bot Settings → Menu Button → Configure → URL `https://bytefaceai.github.io/byteface-academy/?v=8`. Вход в один клик из бота.
3. **Вебхook воркера:** `https://bfa-api.byteface.workers.dev/webhook/<WEBHOOK_SECRET>` (ставится деплоем; см. конец вывода `deploy-api.mjs`).
4. **Авторизация на сайте:** Telegram Login Widget → `tg` payload (id, first_name, username, auth_date, hash). Подпись: `hash = HMAC-SHA256(key = SHA256(BOT_TOKEN), msg = поля-сортированные-по-ключу, соединённые через \n)`. Проверяется в `/api/verify`. Там же берутся username, имя и аватар (`https://t.me/i/userpic/320/{username}.jpg`).
5. **Права:** агент работает от имени пользователя (ключ синхронизации), админских прав у него нет.

## 9. Голосовой агент

### Как работает
1. Клиент записывает голос → распознавание: **Vosk офлайн** (модель `public/models/vosk-model-small-ru.tar.gz`, переключатель в панели агента) — ключи и сеть не нужны.
2. Текст уходит на `POST /api/ai` воркера.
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

```bash
cd api
# генерация тестового модуля из worker.js
awk '/---------- Голосовой агент/{f=1} /---------- Tribute: платежи/{f=0} f' worker.js > voice-test.mjs
echo 'export { parseVoiceNote, findAmount, compoundAmount }' >> voice-test.mjs
node fuzz.mjs 150    # 3 круга по 150 «голосовых», каждое — 7 задач; ожидается 0 провалов
```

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
- АПИ воркера для админки: `GET /admin/users` и др. с заголовком `x-admin-token`.

## 12. Домен

- Рабочий URL сейчас: GitHub Pages (см. шапку). Кастомный домен `byteface.online` докупался отдельно; привязка — через DNS (CNAME на `bytefaceai.github.io`) + настройка в Settings → Pages. До завершения настройки DNS сайт доступен по URL GitHub Pages.

## 13. Частые операции — шпаргалка

| Задача | Команда |
|---|---|
| Правка сайта | `npm run dev` → изменения → `tsc --noEmit` → build → коммит main → worktree gh-pages → push |
| Правка агента (только клиент) | как выше, воркер не трогать |
| Правка движка агента | `api/worker.js` → `fuzz.mjs` (0 провалов) → `node deploy-api.mjs` |
| Новый секрет | добавить в `config.local.mjs` + в `deploy-api.mjs` (массив `secrets`) |
| Проверка после деплоя | `node check-api.mjs` + живой тест `/api/ai` |
| Добавить привычку | `HABIT_RULES` в `worker.js` → fuzz → деплой |

## 14. Известные ограничения

- Две суммы под одним глаголом («потратил на такси 1538, сотку на метро» без запятой) — берётся первая.
- Лимит — 7 задач на одну диктовку.
- Офлайн-модель Vosk маленькая — качество распознавания ниже облачных STT; текст можно поправить в превью перед применением.
- GitHub Pages — только статика: вся логика на воркере, данные в KV.

---

*Последнее обновление инструкции: 2026-12-20. Версия голосового агента: v8.*
