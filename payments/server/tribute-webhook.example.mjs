// Референсный обработчик вебхука Tribute (Node.js, без зависимостей).
// Документация: ../README.md и https://wiki.tribute.tg
//
// Запуск: TRIBUTE_API_KEY=<ключ из кабинета> node tribute-webhook.example.mjs
//
// ВАЖНО: это образец контракта. Подписки/пользователи сайта сейчас живут в
// localStorage браузера — для боевого запуска состояние нужно перенести в БД
// и здесь вызывать реальную активацию вместо заглушки activateSubscription.

import { createServer } from 'node:http'
import { createHmac, timingSafeEqual } from 'node:crypto'

const API_KEY = process.env.TRIBUTE_API_KEY
const PORT = process.env.PORT || 8787
if (!API_KEY) {
  console.error('Задайте TRIBUTE_API_KEY (API-ключ из кабинета Tribute)')
  process.exit(1)
}

/** Заглушка: здесь должна быть реальная активация подписки в вашей БД. */
async function activateSubscription({ telegramId, productId, paymentId, amount }) {
  // пример: await db.subscriptions.extendByTelegramId(telegramId, { days: 30 })
  // пример: await db.payments.insert({ id: paymentId, amount, provider: 'tribute', status: 'succeeded' })
  console.log('Активируем подписку:', { telegramId, productId, paymentId, amount })
}

function verifySignature(rawBody, signatureHeader) {
  if (!signatureHeader) return false
  const expected = createHmac('sha256', API_KEY).update(rawBody).digest('hex')
  const a = Buffer.from(signatureHeader, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  return a.length === b.length && timingSafeEqual(a, b)
}

const server = createServer(async (req, res) => {
  if (req.method !== 'POST' || !req.url.startsWith('/tribute/webhook')) {
    res.writeHead(404).end('not found')
    return
  }

  const rawBody = await new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })

  // Подпись проверяется по СЫРОМУ телу, до JSON.parse
  if (!verifySignature(rawBody, req.headers['trbt-signature'])) {
    res.writeHead(401).end('invalid signature')
    return
  }

  let event
  try {
    event = JSON.parse(rawBody.toString('utf8'))
  } catch {
    res.writeHead(400).end('invalid json')
    return
  }

  // Идемпотентность: повторная доставка того же события не должна плодить дубликаты.
  const paymentId = event.payment_id || event.id
  // const already = await db.payments.exists(paymentId)
  // if (already) { res.writeHead(200).end('ok'); return }

  const isPaid = event.status === 'paid' || event.status === 'success' || event.event === 'payment_success'
  if (isPaid && event.telegram_id) {
    await activateSubscription({
      telegramId: event.telegram_id,
      productId: event.product_id,
      paymentId,
      amount: event.amount,
    })
  }

  // Отвечаем 200 только после надёжной записи — иначе Tribute переотправит вебхук
  // (повторы: 5 мин, 15 мин, 30 мин, 1 ч, 10 ч).
  res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true }))
})

server.listen(PORT, () => console.log(`Tribute webhook listening on :${PORT}/tribute/webhook`))
