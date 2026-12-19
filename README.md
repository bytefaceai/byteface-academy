# ByteFace Academy

Обучающая платформа: направления, видеоуроки с прогрессом просмотра, подписка Lite, админ-панель.

Стек: React 19 + TypeScript + Vite + Tailwind CSS + shadcn/ui. Данные демо-режима хранятся в `localStorage`.

## Запуск локально

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # сборка в dist/ (базовый путь '/')
```

## Переменные окружения

Копировать `.env.example` → `.env`:

| Переменная | Назначение |
|---|---|
| `VITE_TELEGRAM_BOT_NAME` | Юзернейм бота (без @) для Telegram Login Widget. Домен привязать через @BotFather (`/setdomain`). Без неё — демо-вход. |
| `VITE_TRIBUTE_PAY_URL` | Ссылка на товар «Подписка Lite» из Tribute. Без неё — демо-оплата. |

## Публикация на GitHub Pages

Сборка для Pages живёт на подпути `/<repo>/` (задаётся `GH_PAGES_BASE`).

```bash
npm install
MSYS_NO_PATHCONV=1 GH_PAGES_BASE=/byteface-academy/ npx vite build
git checkout gh-pages
git rm -rf .
cp dist/index.html dist/404.html .
cp -r dist/assets .
git add -A && git commit -m "deploy"
git push origin gh-pages
```

В настройках репозитория GitHub: **Settings → Pages → Source: Deploy from a branch → gh-pages /(root)**.
Сайт будет доступен по адресу `https://<логин>.github.io/byteface-academy/`.

## Оплата

Сценарий оплаты подписки Lite подготовлен под [Tribute](https://tribute.tg): инструкция и образец
серверного вебхука — в [`payments/README.md`](payments/README.md).
