import { readFile } from 'fs/promises'

// Все секреты — в config.local.mjs (в .gitignore). Пример заполнения: config.example.mjs
import { TOKEN, BOT_TOKEN, WEBHOOK_SECRET, ADMIN_TOKEN, TRB_SECRET, TRB_API_KEY, AI_API_KEY, AI_API_BASE, AI_MODEL } from './config.local.mjs'
const ACC = '3e2d94d4d858f6c899609b96f4908a5d'
const KV_ID = 'b9d952a92f794ab99fe3752f76511c8e'

const api = (path, init) =>
  fetch(`https://api.cloudflare.com/client/v4/accounts/${ACC}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${TOKEN}`, ...(init?.headers || {}) },
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))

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

// 2. Секреты
const secrets = [['BOT_TOKEN', BOT_TOKEN], ['WEBHOOK_SECRET', WEBHOOK_SECRET], ['ADMIN_TOKEN', ADMIN_TOKEN], ['TRB_SECRET', TRB_SECRET]]
if (TRB_API_KEY) secrets.push(['TRB_API_KEY', TRB_API_KEY])
if (AI_API_KEY) secrets.push(['AI_API_KEY', AI_API_KEY])
if (AI_API_BASE) secrets.push(['AI_API_BASE', AI_API_BASE])
if (AI_MODEL) secrets.push(['AI_MODEL', AI_MODEL])
for (const [name, text] of secrets) {
  const s = await api('/workers/scripts/bfa-api/secrets', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, text, type: 'secret_text' }),
  })
  console.log(`secret ${name}:`, s.status, s.body?.success ? 'OK' : JSON.stringify(s.body?.errors))
}
console.log('WEBHOOK_SECRET =', WEBHOOK_SECRET)
console.log('TRIBUTE_WEBHOOK_URL =', `https://bfa-api.byteface.workers.dev/webhook/tribute/${TRB_SECRET}`)

// 3. Гарантированно восстанавливаем привязки (загрузка кода сбрасывает KV)
const settingsFd = new FormData()
settingsFd.append('settings', JSON.stringify({
  bindings: [
    { name: 'BFA', type: 'kv_namespace', namespace_id: KV_ID },
    { name: 'BOT_TOKEN', type: 'inherit' },
    { name: 'WEBHOOK_SECRET', type: 'inherit' },
    { name: 'ADMIN_TOKEN', type: 'inherit' },
    { name: 'TRB_SECRET', type: 'inherit' },
    ...(TRB_API_KEY ? [{ name: 'TRB_API_KEY', type: 'inherit' }] : []),
    ...(AI_API_KEY ? [{ name: 'AI_API_KEY', type: 'inherit' }] : []),
    ...(AI_API_BASE ? [{ name: 'AI_API_BASE', type: 'inherit' }] : []),
    ...(AI_MODEL ? [{ name: 'AI_MODEL', type: 'inherit' }] : []),
  ],
}))
const st = await api('/workers/scripts/bfa-api/settings', { method: 'PATCH', body: settingsFd })
console.log('settings (kv binding):', st.status, st.body?.success ? 'OK' : JSON.stringify(st.body?.errors))
