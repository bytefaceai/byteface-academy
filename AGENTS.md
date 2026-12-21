# AGENTS.md — правила работы для агентов (ByteFace Academy)

> Начинай работу с этого файла, затем читай `README.md`. Не используй абсолютные пути со старого устройства: все команды выполняются от корня склонированного репозитория.

## Ключевые факты

- **Живой сайт:** https://bytefaceai.github.io/byteface-academy/
- **API:** https://bfa-api.byteface.workers.dev/
- **Бот:** @Bytefacegg_bot
- **Репозиторий:** https://github.com/bytefaceai/byteface-academy (публичный, секретов в коде нет)
- **Локальный preview:** `npm run dev` → http://localhost:5173
- **Требования:** Git, Node.js 22+, npm; на Windows удобен Git Bash.

## Первый запуск на новом устройстве

```bash
git clone https://github.com/bytefaceai/byteface-academy.git
cd byteface-academy
npm ci
npm run build:pages
npm run test:voice
cd api
node security-test.mjs
node fuzz.mjs 150
node check-api.mjs
```

Последняя команда без локальных секретов выполнит только публичные production smoke-проверки. Это нормально.

Автор коммитов:

```bash
git config user.name "ByteFace Academy"
git config user.email "dev@byteface.academy"
```

Для push используй аккаунт `bytefaceai` с правом записи. Предпочтительны Git Credential Manager (`git config credential.helper manager`) или `gh auth login`. **Не используй `credential.helper store`, не вставляй токен в remote URL и не применяй посторонний GitHub-аккаунт.**

## Секреты

- Локальные значения живут в `api/config.local.mjs`; шаблон — `api/config.example.mjs`. Файл игнорируется Git.
- Создавать файл необязательно: фронтенд, unit/fuzz/security-тесты и production smoke работают без него.
- Для разового деплоя Worker используй `CF_API_TOKEN` во временной переменной окружения (команды со скрытым вводом — README §7).
- Не отправляй секреты в чат, логи, скриншоты, Git, URL или generated-файлы. Перенос между устройствами — через менеджер паролей.
- Пустое поле локального конфига при деплое означает **«не менять серверный секрет»**. Не пытайся «восстановить» секрет, заменяя его пустой строкой.

## Железные правила

1. Перед правками: `git pull --ff-only origin main`. Если ветка разошлась, сначала аккуратно интегрируй удалённые изменения; никакого force-push.
2. После правок: тесты → коммит в `main` → push → деплой затронутой части → production-проверка.
3. **Сайт:** `npm run build:pages`, затем публикация `dist` через отдельный worktree в `gh-pages` по README §6. Проверь, что `index-*.js` на сайте совпадает с `dist`.
4. **Worker:** только `cd api && node deploy-api.mjs`. Скрипт сохраняет существующие серверные секреты и восстанавливает KV-привязки. Не перенаправляй его вывод в pipe.
5. После изменений `api/worker.js` обязательны:
   ```bash
   npm run test:voice
   cd api
   node security-test.mjs
   node fuzz.mjs 150
   ```
   Ожидается 9/9 регрессионных сценариев и 0 фузз-провалов.
6. После деплоя Worker: `cd api && node check-api.mjs`. Без Telegram-секретов подписанные CRUD/webhook-проверки пропускаются — явно отмечай это в результате.
7. Живая база — Cloudflare KV «BFA». Не удаляй и не пересоздавай Worker вручную: это может сбросить привязки.
8. Не перезаписывай более новую удалённую работу старой локальной копией. Перед повторным деплоем сравни `main`, `gh-pages`, локальную сборку и live-хэш.

## Что уже реализовано

- Пятиступенчатый онбординг: доход, спорт, лекарства, язык; записи создаются в трекере и планере.
- Трекер: сроки и недельные цели привычек, количественный прогресс, дневник, серии, челленджи, награды, Health/CSV.
- Финансы: счета, операции, капитал, подписки, цели, долги, импорт/отчёты; канонические категории в `src/lib/categories.ts`, цветная диаграмма и объединённые лимиты.
- Голосовой агент: суммы с «половиной тысячи», склеенные фразы, нормализация названий событий и категорий, редактируемое превью.
- Worker: Bearer-ключи синхронизации, защищённые admin/payment-маршруты, деплой без затирания существующих секретов.
- Тесты: детерминированная регрессия, security regression, фуззинг с локальными датами, публичные production smoke-проверки.

## Карта проекта

- `src/pages/` — страницы кабинета и админки.
- `src/components/Onboarding.tsx` — первичная настройка.
- `src/components/VoiceAgent.tsx` — запись, превью и применение голосовых действий.
- `src/store/PersonalStore.tsx` — личные данные и синхронизация.
- `src/lib/categories.ts` — единая нормализация финансовых категорий.
- `api/worker.js` — backend и `parseVoiceNote`.
- `api/deploy-api.mjs` — деплой Worker + сохранение секретов + KV.
- `api/voice-regression.mjs` — генерация `voice-test.mjs` и детерминированные проверки.
- `api/fuzz.mjs`, `api/security-test.mjs`, `api/check-api.mjs` — остальные проверки.

## Завершение задачи

Проверь `git status`, отсутствие секретов в diff, сборку и нужные тесты. Обнови README/этот файл, если изменились архитектура, команды или процесс деплоя. В ответе укажи commit, что именно опубликовано и какие проверки реально выполнены.

*Обновлено: 2026-12-22.*
