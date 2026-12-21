# AGENTS.md — правила работы для агентов (ByteFace Academy)

> **Всем агентам: начинай работу с этого файла.** Исходная информация о проекте — в `README.md`
> (там полная инструкция: архитектура, деплой, секреты, голосовой агент, платежи).
> Этот файл — короткая шпаргалка и правила, чтобы задачи не путались.

## Ключевые факты

- **Живой сайт:** https://bytefaceai.github.io/byteface-academy/
- **API (воркер):** https://bfa-api.byteface.workers.dev/
- **Бот:** @Bytefacegg_bot
- **Репозиторий:** https://github.com/bytefaceai/byteface-academy (публичный! Секретов в коде НЕТ)
- **Локальный превью:** `npm run dev` → http://localhost:5173

## Первый запуск на новом устройстве

Если ты агент на новом устройстве / новой учётной записи Kimi — пройди эти шаги:

1. **Склонируй проект:**
   ```bash
   git clone https://github.com/bytefaceai/byteface-academy.git
   cd byteface-academy
   npm install
   ```
2. **Заполни секреты воркера:** скопируй `api/config.example.mjs` → `api/config.local.mjs`
   и впиши значения (что и где взять — README §4). Без этого деплой воркера не работает,
   но правки фронтенда и локальный превью (`npm run dev`) работают и без него.
3. **Получи доступ на push.** Токен из другого устройства здесь НЕ действует — выбери один путь:
   - **Через браузер:** владелец заходит в GitHub под bytefaceai → агент пушит через
     веб-интерфейс (как описано в разделе «Порядок работы») или создаёт новый токен
     (Settings → Developer Settings → Personal access tokens → classic, scope `public_repo`, бессрочный).
   - **С токеном:** если владелец дал токен — сохрани его только в эту папку:
     ```bash
     git config credential.useHttpPath true
     git config credential.helper store
     printf "protocol=https\nhost=github.com\npath=bytefaceai/byteface-academy.git\nusername=bytefaceai\npassword=<ТОКЕН>\n\n" | git credential approve
     ```
4. **Проверь доступ:** `git push origin main` на пустом коммите или через `git fetch`
   с вводом токена. Если 403 — возвращайся к шагу 3.
5. **Автор коммитов на этом устройстве:**
   ```bash
   git config user.name "ByteFace Academy"
   git config user.email "dev@byteface.academy"
   ```

> ⚠️ `api/config.local.mjs` — НЕ в git. При переезде переносится вручную (парольный
> менеджер/флешка), см. README §3.

## Железные правила

0. **Аккаунт sorokin1969s к этому проекту НЕ ПРИМЕНЯТЬ.** Никаких коммитов, пушей и
   следов этого аккаунта: автор коммитов — `ByteFace Academy <dev@byteface.academy>`,
   push — из консоли по токену bytefaceai (сохранён в git credential этой папки,
   scope `public_repo`, бессрочный) или через веб-интерфейс GitHub (сессия bytefaceai).
1. **Сначала `git pull`** — перед любыми правками. После правок: коммит + push в `main`.
2. **Секреты** живут только в `api/config.local.mjs` (в `.gitignore`). Никогда не коммить их,
   не копировать в чаты/логи, не пушить. Шаблон — `api/config.example.mjs`.
3. **Деплой сайта** — только через worktree на ветку `gh-pages` (команды в README §6).
   Проверка: хэш `index-*.js` на сайте == хэш в `dist/`.
4. **Деплой воркера** — только `cd api && node deploy-api.mjs`. НИКОГДА не перенаправляй
   его вывод в pipe (`| head`) — SIGPIPE убьёт скрипт до восстановления KV-привязок.
5. **Правил голосового агента** (`parseVoiceNote` в `api/worker.js`): после любой правки
   прогнать `node fuzz.mjs 150` — должно быть 0 провалов, потом деплой воркера.
6. **Живая база** — в Cloudflare KV «BFA». Удаление/пересоздание воркера сбрасывает
   привязки KV — восстанавливает `deploy-api.mjs`.
7. После любого деплоя — `node check-api.mjs` (сквозной тест на проде).

## Порядок работы над задачей

1. Прочитать `README.md` (актуальная инструкция, обновлена 2026-12-20, агент v8).
2. `git pull` в `C:\Users\CyberX\Documents\kimi\projects\byteface-academy`.
3. Правка → `tsc --noEmit` → сборка → коммит в `main` → деплой (сайт/воркер по шпаргалке README §13).
4. Проверка на живом сайте + `check-api.mjs`.
5. Обновить README.md/этот файл, если изменилась архитектура или появился новый раздел.

## Карта (подробности в README.md)

- `src/` — React SPA (Vite + Tailwind): страницы в `src/pages/`, компоненты в `src/components/`, API-клиент `src/lib/api.ts`
- `api/worker.js` — весь бэкенд на Cloudflare Worker (авторизация TG, синхронизация KV, голосовой движок, Tribute-платежи, бот)
- `api/deploy-api.mjs` — деплой воркера + секреты + восстановление KV
- `public/models/` — офлайн-модель Vosk (~46 МБ, в git-lfs/релизах — см. README)
- Тесты воркера: `api/check-api.mjs`, фуззинг агента: `api/fuzz.mjs`

*Создано: 2026-12-21. Если меняешь процессы — обнови этот файл сразу.*
