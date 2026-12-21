// ЛОКАЛЬНЫЕ СЕКРЕТЫ — файл в .gitignore, в репозиторий НЕ коммитится.
// Скопируй config.example.mjs в config.local.mjs и впиши свои значения.

export const TOKEN = '' // Cloudflare API token (Workers:Edit); можно вместо этого задать CF_API_TOKEN только на время деплоя
export const BOT_TOKEN = '' // токен Telegram-бота от @BotFather
export const WEBHOOK_SECRET = '' // любая случайная строка для вебхука бота
export const ADMIN_TOKEN = '' // токен доступа к админ-эндпоинтам
export const TRB_SECRET = '' // секретный путь вебхука Tribute (trbwh_...)
export const TRB_API_KEY = '' // ключ API Tribute (пусто = вебхук отвечает 503)
export const AI_API_KEY = '' // OpenAI-совместимый ключ (Groq gsk_..., Mistral)
export const AI_API_BASE = '' // например https://api.groq.com/openai/v1
export const AI_MODEL = '' // например llama-3.3-70b-versatile
