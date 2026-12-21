// Сборка для GitHub Pages: база /byteface-academy/ + имя Telegram-бота для авторизации.
// Кроссплатформенно (Windows/macOS/Linux) — без cross-env.
import { spawnSync } from 'node:child_process'

process.env.GH_PAGES_BASE = '/byteface-academy/'
process.env.VITE_TELEGRAM_BOT_NAME = 'Bytefacegg_bot'

const r = spawnSync('npx', ['vite', 'build'], { stdio: 'inherit', shell: true })
process.exit(r.status ?? 1)
