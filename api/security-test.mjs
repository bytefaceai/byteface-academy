import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

// worker.js используется Cloudflare как ES-модуль, хотя пакет api помечен commonjs.
const source = await readFile(new URL('./worker.js', import.meta.url), 'utf8')
const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)

class MemoryKV {
  constructor() { this.values = new Map() }
  async get(key) { return this.values.get(key) ?? null }
  async put(key, value) { this.values.set(key, String(value)) }
  async delete(key) { this.values.delete(key) }
  async list({ prefix = '' } = {}) {
    return { keys: [...this.values.keys()].filter((key) => key.startsWith(prefix)).sort().map((name) => ({ name })) }
  }
}

const BOT_TOKEN = '123456:test-only-token'
const ADMIN_TOKEN = 'test-only-admin-token'
const TRB_API_KEY = 'test-only-tribute-key'
const TRB_SECRET = 'test-tribute-path'
const env = {
  BFA: new MemoryKV(),
  BOT_TOKEN,
  ADMIN_TOKEN,
  TRB_API_KEY,
  TRB_SECRET,
  WEBHOOK_SECRET: 'test-telegram-path',
}

async function hmac(keyBytes, text) {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text))
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function signTelegram(fields) {
  const data = Object.keys(fields).sort().map((key) => `${key}=${fields[key]}`).join('\n')
  const secret = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(BOT_TOKEN)))
  return { ...fields, hash: await hmac(secret, data) }
}

async function signMiniApp(fields) {
  const data = Object.keys(fields).sort().map((key) => `${key}=${fields[key]}`).join('\n')
  const webAppKey = await crypto.subtle.importKey('raw', new TextEncoder().encode('WebAppData'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const secret = new Uint8Array(await crypto.subtle.sign('HMAC', webAppKey, new TextEncoder().encode(BOT_TOKEN)))
  const hash = await hmac(secret, data)
  return new URLSearchParams({ ...fields, hash }).toString()
}

async function call(path, { method = 'GET', body, raw, headers = {}, targetEnv = env } = {}) {
  const payload = raw ?? (body === undefined ? undefined : JSON.stringify(body))
  const request = new Request(`https://worker.test${path}`, {
    method,
    headers: { ...(payload !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: payload,
  })
  return worker.fetch(request, targetEnv)
}

async function signedTribute(event) {
  const raw = JSON.stringify(event)
  return call(`/webhook/tribute/${TRB_SECRET}`, {
    method: 'POST',
    raw,
    headers: { 'trbt-signature': await hmac(new TextEncoder().encode(TRB_API_KEY), raw) },
  })
}

const now = Math.floor(Date.now() / 1000)
const validTg = await signTelegram({ id: 424242, first_name: 'Test', username: 'security_test', auth_date: now })

// Telegram: подпись обязательна, auth_date обязателен и ограничен по возрасту.
assert.equal((await call('/api/verify', { method: 'POST', body: { tg: await signTelegram({ id: 1, first_name: 'NoDate' }) } })).status, 403)
assert.equal((await call('/api/verify', { method: 'POST', body: { tg: await signTelegram({ id: 1, auth_date: now - 90000 }) } })).status, 403)
assert.equal((await call('/api/verify', { method: 'POST', body: { tg: await signTelegram({ id: 1, auth_date: now + 900 }) } })).status, 403)
const verified = await call('/api/verify', { method: 'POST', body: { tg: validTg } })
assert.equal(verified.status, 200)
assert.equal((await verified.json()).user.id, 424242)
const miniAppData = await signMiniApp({ auth_date: String(now), user: JSON.stringify({ id: 424242, first_name: 'MiniApp' }) })
const miniAppVerified = await call('/api/verify', { method: 'POST', body: { initData: miniAppData } })
assert.equal(miniAppVerified.status, 200)
assert.equal((await miniAppVerified.json()).user.first_name, 'MiniApp')
const tamperedMiniApp = miniAppData.replace('MiniApp', 'Forged')
assert.equal((await call('/api/verify', { method: 'POST', body: { initData: tamperedMiniApp } })).status, 403)

// Нельзя зарегистрировать или перезаписать чужой профиль без подписи.
const forged = await call('/api/register', { method: 'POST', body: { tg: { id: 999, first_name: 'Forged' } } })
assert.equal(forged.status, 403)
assert.equal(await env.BFA.get('user:999'), null)
assert.equal((await call('/api/register', { method: 'POST', body: { tg: validTg } })).status, 200)
assert.ok(await env.BFA.get('user:424242'))

// PII доступна только с админ-токеном.
assert.equal((await call('/api/users')).status, 401)
const users = await call('/api/users', { headers: { 'X-Admin-Token': ADMIN_TOKEN } })
assert.equal(users.status, 200)
assert.equal((await users.json()).users.length, 1)

// Ключ не принимается из query string; Bearer-заголовок работает.
const keyResponse = await call('/api/key', { method: 'POST', body: { tg: validTg } })
const syncKey = (await keyResponse.json()).key
assert.equal(typeof syncKey, 'string')
assert.equal((await call(`/api/tx?key=${syncKey}`)).status, 403)
assert.equal((await call('/api/tx', { headers: { Authorization: `Bearer ${syncKey}` } })).status, 200)
assert.equal((await call(`/api/entitlement?key=${syncKey}`)).status, 403)
assert.equal((await call('/api/entitlement', { headers: { Authorization: `Bearer ${syncKey}` } })).status, 200)

// Вебхук с неверной подписью отклоняется; неизвестный продукт не выдаёт доступ.
assert.equal((await call(`/webhook/tribute/${TRB_SECRET}`, { method: 'POST', body: { name: 'new_digital_product' }, headers: { 'trbt-signature': 'bad' } })).status, 401)
await signedTribute({
  name: 'new_digital_product',
  created_at: '2026-12-21T12:00:00Z',
  payload: { telegram_user_id: 777, product_id: 'unknown', purchase_id: 'purchase-unknown' },
})
assert.equal(await env.BFA.get('sub:777'), null)

// Повтор одной и той же подписанной доставки не продлевает подписку повторно.
await env.BFA.put('cfg:trbmap', JSON.stringify({ products: {}, subscriptions: { monthly: { plan: 'lite', days: 30 } } }))
await env.BFA.put('sub:777', JSON.stringify({ plan: 'lite', until: new Date(Date.now() + 10 * 864e5).toISOString() }))
const renewal = {
  name: 'renewed_subscription',
  created_at: '2026-12-21T12:34:56Z',
  payload: {
    telegram_user_id: 777,
    subscription_id: 'subscription-1',
    period_id: 'monthly',
    expires_at: new Date(Date.now() + 864e5).toISOString(),
  },
}
assert.equal((await signedTribute(renewal)).status, 200)
const firstUntil = JSON.parse(await env.BFA.get('sub:777')).until
assert.equal((await signedTribute(renewal)).status, 200)
const secondUntil = JSON.parse(await env.BFA.get('sub:777')).until
assert.equal(secondUntil, firstUntil)
assert.equal((await env.BFA.list({ prefix: 'pay:777:' })).keys.length, 1)

// Пустой секрет вебхука не открывает маршрут; неизвестные пути возвращают 404.
assert.equal((await call('/webhook/', { method: 'POST', body: {}, targetEnv: { ...env, WEBHOOK_SECRET: '' } })).status, 503)
assert.equal((await call('/does-not-exist')).status, 404)
const preflight = await call('/api/tx', { method: 'OPTIONS', headers: { Origin: 'https://unrelated.github.io' } })
assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), 'https://bytefaceai.github.io')

// Внешний ответ об ошибке не содержит stack trace или внутреннее сообщение.
const brokenEnv = { ...env, BFA: { async list() { throw new Error('sensitive internal detail') } } }
const originalError = console.error
console.error = () => {}
const internal = await call('/api/users', { headers: { 'X-Admin-Token': ADMIN_TOKEN }, targetEnv: brokenEnv })
console.error = originalError
assert.equal(internal.status, 500)
const internalBody = await internal.text()
assert.equal(internalBody.includes('sensitive internal detail'), false)
assert.equal(internalBody.includes('stack'), false)

console.log('Security regression tests: all checks passed')
