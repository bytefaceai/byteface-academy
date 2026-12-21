// Сквозная проверка Worker'а: verify → key → tx CRUD → webhook бота.
// Без config.local.mjs выполняются публичные smoke-проверки, подписанные — пропускаются.
const { BOT_TOKEN = '', WEBHOOK_SECRET: SECRET = '' } = await import('./config.local.mjs').catch(() => ({}))
const API = 'https://bfa-api.byteface.workers.dev'
const auth = (key) => ({ Authorization: `Bearer ${key}` })
let passed = 0, failed = 0
const check = (name, ok, extra = '') => {
  ok ? passed++ : failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`)
}

// KV на глобальной сети: запись видна не мгновенно — опрашиваем, пока предикат не сработает (до ~6 с)
async function waitTxs(key, pred, attempts = 12) {
  for (let i = 0; i < attempts; i++) {
    await new Promise((r) => setTimeout(r, i === 0 ? 100 : 500))
    const l = await fetch(`${API}/api/tx`, { headers: auth(key) }).then((r) => r.json())
    const txs = l.txs || []
    if (pred(txs)) return txs
  }
  return null
}

// Подписываем payload как настоящий Login Widget
async function signTgPayload(fields) {
  const dataCheck = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join('\n')
  const secretKey = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(BOT_TOKEN)))
  const key = await crypto.subtle.importKey('raw', secretKey, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(dataCheck))
  const hash = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return { ...fields, hash }
}

const root = await fetch(API + '/').then((r) => r.json().catch(() => null))
check('root: worker отвечает', !!root && root.service === 'byteface-academy-api')

const bad = await fetch(API + '/api/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tg: { id: 1, hash: 'deadbeef' } }) })
check('verify: поддельная подпись отклонена', bad.status === 403)

if (!BOT_TOKEN || !SECRET) {
  const users = await fetch(`${API}/api/users`).then((r) => r.status)
  check('users: реестр закрыт без админ-токена', users === 401)
  const noAuthTx = await fetch(`${API}/api/tx`).then((r) => r.status)
  check('tx: запрос без Bearer-ключа отклонён', noAuthTx === 403)
  const missing = await fetch(`${API}/definitely-not-found`).then((r) => r.status)
  check('routing: неизвестный путь возвращает 404', missing === 404)
  console.log('SKIP  Подписанные CRUD/webhook-проверки: локальные Telegram-секреты не заданы')
} else {
const tg = await signTgPayload({ id: 424242, first_name: 'Тест', username: 'qa_tester', auth_date: Math.floor(Date.now() / 1000) })
const good = await fetch(API + '/api/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tg }) }).then((r) => r.json())
check('verify: настоящая подпись принята', good.ok === true)

const keyRes = await fetch(API + '/api/key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tg }) }).then((r) => r.json())
check('key: ключ выдан', typeof keyRes.key === 'string' && keyRes.key.length === 24)
const key = keyRes.key

const key2 = await fetch(API + '/api/key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tg }) }).then((r) => r.json())
check('key: тот же ключ при повторном запросе', key2.key === key)

const noKey = await fetch(`${API}/api/tx?key=wrong`).then((r) => r.status)
check('tx: чужой ключ отклонён', noKey === 403)

const added = await fetch(`${API}/api/tx`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...auth(key) }, body: JSON.stringify({ type: 'expense', amount: 777, category: 'Тест категория', note: 'с сайта' }) }).then((r) => r.json())
check('tx: операция добавлена', !!added.tx && added.tx.amount === 777, added.tx?.id)

const list = await waitTxs(key, (txs) => txs.some((t) => t.id === added.tx.id && t.category === 'Тест категория'))
check('tx: операция в списке', !!list)

// Эмуляция сообщения боту «500 еда»
const wh = await fetch(`${API}/webhook/${SECRET}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ message: { from: { id: 424242 }, chat: { id: 424242 }, text: '500 еда' } }),
}).then((r) => r.json())
check('webhook: сообщение принято', wh.ok === true)

const list2 = await waitTxs(key, (txs) => txs.some((t) => t.note === 'из Telegram' && t.amount === 500))
const botTx = list2 ? list2.find((t) => t.note === 'из Telegram' && t.amount === 500) : null
check('webhook: расход от бота записан', !!botTx, botTx?.id)

const del = await fetch(`${API}/api/tx?id=${added.tx.id}`, { method: 'DELETE', headers: auth(key) }).then((r) => r.json())
const del2 = botTx ? await fetch(`${API}/api/tx?id=${botTx.id}`, { method: 'DELETE', headers: auth(key) }).then((r) => r.json()) : { ok: false }
check('tx: обе операции удалены', del.ok && del2.ok)

const list3 = await waitTxs(key, (txs) => txs.length === 0)
check('tx: список пуст после удаления', !!list3)
}

console.log(`\nИтог: ${passed}/${passed + failed} проверок пройдено`)
if (failed) process.exitCode = 1
