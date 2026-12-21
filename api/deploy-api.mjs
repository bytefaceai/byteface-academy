import { readFile } from 'fs/promises'

// Секреты — в config.local.mjs (в .gitignore) или во временных переменных окружения.
// CF_API_TOKEN позволяет обновить код без создания config.local.mjs и без записи ключа в файл.
const config = await import('./config.local.mjs').catch(() => ({}))
const TOKEN = process.env.CF_API_TOKEN || config.TOKEN || ''
const { BOT_TOKEN = '', WEBHOOK_SECRET = '', ADMIN_TOKEN = '', TRB_SECRET = '', TRB_API_KEY = '', AI_API_KEY = '', AI_API_BASE = '', AI_MODEL = '' } = config
if (!TOKEN) throw new Error('Set CF_API_TOKEN or TOKEN in api/config.local.mjs')
const ACC = '3e2d94d4d858f6c899609b96f4908a5d'
const KV_ID = 'b9d952a92f794ab99fe3752f76511c8e'

const api = (path, init) =>
  fetch(`https://api.cloudflare.com/client/v4/accounts/${ACC}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${TOKEN}`, ...(init?.headers || {}) },
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))

// Сохраняем имена действующих серверных секретов: локальный конфиг может содержать только TOKEN.
const currentSettings = await api('/workers/scripts/bfa-api/settings')
if (currentSettings.status !== 200 || !currentSettings.body?.success) {
  throw new Error(`Cannot read current Worker settings: ${currentSettings.status}`)
}
const existingSecretNames = (currentSettings.body.result?.bindings || [])
  .filter((binding) => binding.type === 'secret_text' || binding.type === 'inherit')
  .map((binding) => binding.name)

// 1. Деплой скрипта (multipart: metadata + модуль)
const script = await readFile('worker.js', 'utf8')
const metadata = {
  main_module: 'worker.js',
  compatibility_date: '2025-01-01',
  workers_dev: true,
  kv_namespaces: [{ binding: 'BFA', id: KV_ID }],
}
const fd = new FormData()
fd.append('metadata', JSON.stringify(metadata))
fd.append('worker.js', new Blob([script], { type: 'application/javascript+module' }), 'worker.js')
const dep = await api('/workers/scripts/bfa-api', { method: 'PUT', body: fd })
console.log('deploy:', dep.status, dep.body?.success ? 'OK' : JSON.stringify(dep.body?.errors))
if (dep.status !== 200 || !dep.body?.success) throw new Error('Worker deployment failed')

// 2. Секреты
const secrets = [['BOT_TOKEN', BOT_TOKEN], ['WEBHOOK_SECRET', WEBHOOK_SECRET], ['ADMIN_TOKEN', ADMIN_TOKEN], ['TRB_SECRET', TRB_SECRET]]
if (TRB_API_KEY) secrets.push(['TRB_API_KEY', TRB_API_KEY])
if (AI_API_KEY) secrets.push(['AI_API_KEY', AI_API_KEY])
if (AI_API_BASE) secrets.push(['AI_API_BASE', AI_API_BASE])
if (AI_MODEL) secrets.push(['AI_MODEL', AI_MODEL])
for (const [name, text] of secrets) {
  if (!text) {
    console.log(`secret ${name}: unchanged`)
    continue
  }
  const s = await api('/workers/scripts/bfa-api/secrets', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, text, type: 'secret_text' }),
  })
  console.log(`secret ${name}:`, s.status, s.body?.success ? 'OK' : JSON.stringify(s.body?.errors))
  if (s.status !== 200 || !s.body?.success) throw new Error(`Secret update failed: ${name}`)
}
console.log('Telegram webhook path: /webhook/<WEBHOOK_SECRET>')
console.log('Tribute webhook path: /webhook/tribute/<TRB_SECRET>')

// 3. Гарантированно восстанавливаем привязки (загрузка кода сбрасывает KV)
const secretNames = new Set([
  ...existingSecretNames,
  ...secrets.filter(([, text]) => Boolean(text)).map(([name]) => name),
])
const settingsFd = new FormData()
settingsFd.append('settings', JSON.stringify({
  bindings: [
    { name: 'BFA', type: 'kv_namespace', namespace_id: KV_ID },
    ...[...secretNames].map((name) => ({ name, type: 'inherit' })),
  ],
}))
const st = await api('/workers/scripts/bfa-api/settings', { method: 'PATCH', body: settingsFd })
console.log('settings (kv binding):', st.status, st.body?.success ? 'OK' : JSON.stringify(st.body?.errors))
if (st.status !== 200 || !st.body?.success) throw new Error('Worker settings restore failed')
