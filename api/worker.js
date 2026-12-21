/**
 * ByteFace Academy — бэкенд на Cloudflare Workers.
 *
 * Что умеет:
 *  POST /api/verify  — проверка подлинности данных Telegram Login Widget (HMAC с токеном бота)
 *  POST /api/key     — выдача/возврат персонального ключа синхронизации (нужен проверенный TG-пayload)
 *  GET/POST/DELETE /api/tx — операции финансов пользователя (Authorization: Bearer <key>)
 *  POST /api/register — регистрация проверенного Telegram-профиля в центральном реестре
 *  GET  /api/users    — список пользователей (X-Admin-Token)
 *  POST /webhook/tribute/SECRET — платёжные вебхуки Tribute (HMAC в заголовке trbt-signature)
 *  GET  /api/entitlement — платный доступ пользователя + последние платежи (Bearer key)
 *  GET  /api/paylinks — публичные ссылки на оплату (cfg:paylinks)
 *  POST /api/config (X-Admin-Token) — настройка ссылок оплаты и маппинга Tribute-продуктов
 *  POST /webhook/SECRET — webhook Telegram-бота: «500 еда» → расход в кабинете
 *  POST /api/ai — голосовой ИИ-агент: текст → структурированные действия (Bearer key)
 */

const TG_API = (token, method) => `https://api.telegram.org/bot${token}/${method}`

function corsHeaders(origin) {
  const allowed = origin === 'https://bytefaceai.github.io'
    || /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin || '')
  return {
    'Access-Control-Allow-Origin': allowed ? origin : 'https://bytefaceai.github.io',
    'Access-Control-Allow-Headers': 'content-type, authorization, x-admin-token',
    'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'Referrer-Policy': 'no-referrer',
    'Vary': 'Origin',
    'X-Content-Type-Options': 'nosniff',
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } })
}

async function sha256hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function hmacSha256hex(keyBytes, text) {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function safeEqual(a, b) {
  const left = String(a || '')
  const right = String(b || '')
  if (left.length !== right.length || !left.length) return false
  let diff = 0
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i)
  return diff === 0
}

async function readJson(request, maxBytes = 16384) {
  const declared = Number(request.headers.get('Content-Length') || 0)
  if (!Number.isFinite(declared) || declared < 0 || declared > maxBytes) return null
  const raw = await request.text()
  if (new TextEncoder().encode(raw).byteLength > maxBytes) return null
  try {
    const value = JSON.parse(raw)
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

function bearerKey(request) {
  const match = /^Bearer ([A-Za-z0-9_-]{16,64})$/.exec(request.headers.get('Authorization') || '')
  return match ? match[1] : ''
}

function isAdmin(request, env) {
  return Boolean(env.ADMIN_TOKEN) && safeEqual(request.headers.get('X-Admin-Token'), env.ADMIN_TOKEN)
}

function publicTelegramProfile(checked) {
  return {
    id: Number(checked.id),
    first_name: String(checked.first_name || '').slice(0, 64),
    last_name: String(checked.last_name || '').slice(0, 64) || undefined,
    username: String(checked.username || '').slice(0, 64) || undefined,
    photo_url: String(checked.photo_url || '').slice(0, 500) || undefined,
  }
}

async function verifiedTelegramIdentity(body, env) {
  if (!body || !env.BOT_TOKEN) return null
  let checked = await verifyTelegramPayload(body.tg || {}, env.BOT_TOKEN)
  if (!checked && typeof body.initData === 'string' && body.initData.length <= 8192) {
    const params = new URLSearchParams(body.initData)
    const obj = {}
    params.forEach((v, k) => { obj[k] = v })
    checked = await verifyTelegramPayload(obj, env.BOT_TOKEN)
  }
  if (checked && checked.user) {
    try {
      const user = JSON.parse(checked.user)
      if (user && typeof user === 'object' && !Array.isArray(user)) checked = { ...checked, ...user }
    } catch {
      return null
    }
  }
  if (!checked || !/^\d+$/.test(String(checked.id || ''))) return null
  return checked
}

/** Проверка подписи Telegram: Login Widget (hash = HMAC-SHA256(SHA256(bot_token))) и Mini App initData
 *  (hash = HMAC-SHA256(HMAC-SHA256("WebAppData", bot_token))). */
async function verifyTelegramPayload(payload, botToken) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null
  const { hash, signature, ...rest } = payload
  if (typeof hash !== 'string' || !/^[a-f\d]{64}$/i.test(hash) || !botToken) return null
  let ok = false
  const hashLow = hash.toLowerCase()
  // Вариант 1: Login Widget — ключ SHA256(bot_token), без поля signature
  const secretKey = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(botToken)))
  const mk = (fields) => Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join('\n')
  ok = safeEqual(await hmacSha256hex(secretKey, mk(rest)), hashLow)
  if (!ok && signature) {
    ok = safeEqual(await hmacSha256hex(secretKey, mk({ ...rest, signature })), hashLow)
  }
  if (!ok) {
    // Вариант 2: Mini App initData — ключ HMAC-SHA256("WebAppData", bot_token)
    const hmacKey = await crypto.subtle.importKey('raw', new TextEncoder().encode('WebAppData'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const secret2 = new Uint8Array(await crypto.subtle.sign('HMAC', hmacKey, new TextEncoder().encode(botToken)))
    ok = safeEqual(await hmacSha256hex(secret2, mk(rest)), hashLow)
    if (!ok && signature) {
      ok = safeEqual(await hmacSha256hex(secret2, mk({ ...rest, signature })), hashLow)
    }
  }
  if (!ok) return null
  const authDate = Number(rest.auth_date)
  const nowSeconds = Math.floor(Date.now() / 1000)
  // auth_date обязателен: иначе подписанный вход можно повторять бессрочно.
  if (!Number.isSafeInteger(authDate) || authDate <= 0 || nowSeconds - authDate > 86400 || authDate - nowSeconds > 300) return null
  return rest
}

async function tgSendMessage(token, chatId, text, extra = {}) {
  await fetch(TG_API(token, 'sendMessage'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, ...extra }),
  })
}

const fmtAmount = (n) => new Intl.NumberFormat('ru-RU').format(n)

/** «500 еда» → { type, amount, category }. «+10000 зарплата» → доход. */
function parseMoneyMessage(text) {
  const m = String(text || '').trim().match(/^(\+)?([\d\s.,]+)(?:\s+(.+))?$/)
  if (!m) return null
  const amount = Math.round(Number(m[2].replace(/\s/g, '').replace(',', '.')) * 100) / 100
  if (!amount || amount <= 0 || amount > 1e9) return null
  return { type: m[1] ? 'income' : 'expense', amount, category: (m[3] || 'Прочее').trim().slice(0, 60) }
}

const today = () => new Date().toISOString().slice(0, 10)

/* ---------- Голосовой агент: встроенный распознаватель (без ИИ-ключа) ---------- */

const pad2 = (n) => String(n).padStart(2, '0')
const isoAddDays = (iso, n) => {
  const dt = new Date(iso + 'T00:00:00')
  dt.setDate(dt.getDate() + n)
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`
}

const WORD_NUM = { полторы: 1.5, полтора: 1.5, пару: 2, одну: 1, одна: 1, один: 1, два: 2, две: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10, одиннадцать: 11, двенадцать: 12, тринадцать: 13, четырнадцать: 14, пятнадцать: 15, шестнадцать: 16, семнадцать: 17, восемнадцать: 18, девятнадцать: 19, двадцать: 20, тридцать: 30, сорок: 40, пятьдесят: 50, шестьдесят: 60, семьдесят: 70, восемьдесят: 80, девяносто: 90, сто: 100, двести: 200, триста: 300, четыреста: 400, пятьсот: 500, шестьсот: 600, семьсот: 700, восемьсот: 800, девятьсот: 900, сотка: 100, сотку: 100, сотни: 100, полтинник: 50 }

const INCOME_WORDS = /(заработал|заработала|пришло|пришли|получил|получила|получили|подработал|подработала|выиграл|выиграла|вернул|вернули|зарплат|аванс|премия|кэшбэк|кэшбек|доход|перевели|закинул|закинули|фриланс|заказ выполн|дивиденд|кэшбэк пришёл|возврат денег)/
const EXPENSE_WORDS = /(потратил|потратила|потрачено|купил|купила|заплатил|заплатила|оплатил|оплатила|отдал|отдала|взял|взяла|заказал|заказала|ушло|ушли|оплату|списал|списали|заправил|заправился|заправилась|жертвовал|пожертвовал|внёс|внес|оплатила|занес|перевел|перевёл)/
// существительные: фраза без глагола, но с суммой — тоже операция
const EXPENSE_NOUNS = /(аренд|квартплат|за квартиру|коммуналк|интернет|связ[ьи](?![а-я])|бензин|заправк|аптек|лекарств|продукт|еда(?![а-я])|такси|метро|одежд|обув|косметик|кофе(?![а-я])|обед|ужин|завтрак|проезд|парковк|мойк|стирк|ремонт|мебел|техник|билет|отел|путешеств|страховк|налог|кредит|ипотек|долг|займ|медицин|анализ|спортзал|абонемент|доставк|самокат|транспорт)/
const INCOME_NOUNS = /(зарплат|аванс|премия|кэшбэк|кэшбек|фриланс|заказ сдан|дивиденд|возврат|кэш(?![а-я]))/
const REL_DATE_SOURCE = String.raw`через\s+(?:(?:\d+|пару|один|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать)\s+(?:день|дня|дней|неделю|недели|недель)|неделю)`
const CAL_DATE_SOURCE = String.raw`(?:\d{1,2}\s+(?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)(?:\s+\d{4})?|\d{1,2}[./]\d{1,2}(?:[./]\d{4})?)`
const SIMPLE_DATE_SOURCE = String.raw`(?:сегодня|завтра(?![а-я])|послезавтра|вчера|понедельник[а-я]*|вторник[а-я]*|сред(а|у|е|ой|ы)?(?![а-я])|четверг[а-я]*|пятниц[а-я]*|суббот[а-я]*|воскресень[а-я]*)`
const DATE_WORDS = new RegExp(`(${REL_DATE_SOURCE}|${CAL_DATE_SOURCE}|${SIMPLE_DATE_SOURCE})`)
const EVENT_KEYWORDS = /(трениров|встреч|встеч|созвон|звонок|кино|врач|стоматолог|спортзал|шопинг|магазин|покупк|доставк|экзамен|репетици|свидан|смен|стрижк|парикмахер|бассейн|йог|массаж|собеседовани|урок|практик|курьер|банк|документ|обед|ужин|завтрак|ланч|перекус|кофе)/
// глобальные копии для replace/matchAll (исходные без /g, чтобы не ломать .test() плавающим lastIndex)
const DATE_WORDS_G = new RegExp(DATE_WORDS.source, 'g')
const DATE_TAIL = new RegExp(DATE_WORDS.source + '\\s*$')
const EVENT_KEYWORDS_G = new RegExp(EVENT_KEYWORDS.source, 'g')
const MONTH_NUM = { января: 1, февраля: 2, марта: 3, апреля: 4, мая: 5, июня: 6, июля: 7, августа: 8, сентября: 9, октября: 10, ноября: 11, декабря: 12 }
const REL_WITH_NUM = /через\s+(\d+|пару|один|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать)\s+(день|дня|дней|неделю|недели|недель)/
const SCHED_START = /(?<![а-яa-z])(?:запланируй(?:те)?|запланировать|поставь(?:те)?|добавь(?:те)?|напомни(?:те)?|запиши(?:те)?|назначь(?:те)?)(?![а-яa-z])/
const HABIT_START = /(?<![а-я])(?:не\s+(?:курил|пил|вейпил)(?![а-я])|без\s+(?:алкоголя|никотина)|трезвый\s+день|норма\s+воды|принял\s+(?:витамины|бады)|прочитал(?![а-я])(?:\s+книгу)?|почитал(?![а-я])|позанимался(?:\s+спортом)?|потренировался(?![а-я])|сходил\s+в\s+зал|пробежал(?![а-я])|выпил\s+(?:2|два)\s+литра\s+воды)/
const LEAD_FILLER = /^(?:и\s+|а\s+)?(?:будет\s+|запланируй(те)?\s+|запланировать\s+|добавь(те)?\s+|запиши(те)?\s+|напомни(те)?\s+|поставь(те)?\s+|иду\s+|схожу\s+|сходим\s+|поеду\s+|поедем\s+|хочу\s+|надо\s+|нужно\s+|планирую\s+)*(?:(?:мне|нам)\s+)?(?:(?:в\s+|на\s+)?(?:график|планер|расписание|календарь|план)\s+)?(?:на\s+|в\s+|к\s+|по\s+)?/i

function timeOf(clause) {
  const m = clause.match(/(?<![а-яa-z0-9])в\s+(\d{1,2}|один|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать)(?:[:.](\d{2}))?\s*(утра|дня|вечера|ночи)?/)
  if (!m) return null
  let h = /^\d+$/.test(m[1]) ? Number(m[1]) : (WORD_NUM[m[1]] ?? NaN)
  const mm = m[2] || '00'
  const part = m[3] || ''
  if ((part === 'вечера' || part === 'дня') && h < 12) h += 12
  if (part === 'ночи' && h === 12) h = 0
  if (!Number.isFinite(h) || h > 23 || Number(mm) > 59) return null
  return `${pad2(h)}:${mm}`
}

function addHour(hm) {
  const [h, m] = hm.split(':').map(Number)
  return `${pad2((h + 1) % 24)}:${pad2(m)}`
}

function amountOf(str, mult) {
  let n
  const w = str.trim().toLowerCase()
  if (WORD_NUM[w] != null) n = WORD_NUM[w]
  else {
    n = Number(String(str).replace(/\s/g, '').replace(',', '.'))
  }
  if (!Number.isFinite(n) || n <= 0) return null
  if (mult) {
    const m = mult.trim().toLowerCase()
    if (m === 'к' || m.startsWith('тыс') || m.startsWith('косар')) n *= 1000
    else if (m.startsWith('млн') || m.startsWith('лям')) n *= 1e6
  }
  return Math.round(n * 100) / 100
}

const FILLER = /(?<![а-яa-z])(?:короче говоря|если честно|на самом деле|собственно говоря|ситуация следующая|следующая ситуация|дело в том(?![а-я])|смысл в том(?![а-я])|кстати говоря|так вот|в общем|так сказать|непосредственно|как бы|смотри|слушай|слушайте|дружище|друг|бро|братан|короче|кароче|вообще|типа|кстати|прикинь|прикиньте|по факту|собственно|значит|итак|итого|понимаешь|понимаете|реально|блин|ладно|ну)(?![а-яa-z])/g

const SCALE_WORDS = { тысяча: 1e3, тысячи: 1e3, тысяч: 1e3, тысячу: 1e3, миллион: 1e6, миллиона: 1e6, миллионов: 1e6 }

/** Составные числительные: «тысяча пятьсот тридцать восемь» → 1538. */
function compoundAmount(str) {
  let total = 0
  let cur = 0
  for (const w of String(str || '').toLowerCase().split(/\s+/)) {
    if (!w) continue
    if (WORD_NUM[w] != null) cur += WORD_NUM[w]
    else if (SCALE_WORDS[w]) { cur = Math.max(cur, 1) * SCALE_WORDS[w]; total += cur; cur = 0 }
    else return null
  }
  const n = total + cur
  if (n >= 100) return Math.round(n * 100) / 100
  // сленговые суммы меньше 100 — тоже валидны («полтинник» → 50)
  if (/полтинник/.test(str)) return 50
  return null
}

const NUM_RUN = /((?:(?:одиннадцать|двенадцать|тринадцать|четырнадцать|пятнадцать|шестнадцать|семнадцать|восемнадцать|девятнадцать|двадцать|тридцать|пятьдесят|шестьдесят|семьдесят|восемьдесят|девяносто|сорок|двести|триста|четыреста|пятьсот|шестьсот|семьсот|восемьсот|девятьсот|тысяча|тысячи|тысяч|тысячу|миллион[а-я]*|одн[аоу](?![а-я])|один(?![а-я])|два(?![а-я])|две(?![а-я])|три(?![а-я])|четыре(?![а-я])|пять(?![а-я])|шесть(?![а-я])|семь(?![а-я])|восемь(?![а-я])|девять(?![а-я])|десять(?![а-я])|сто(?![а-я])|полторы|пару|сотка|сотку|полтинник)\s*)+)/g

const NUM_RUN_TEST = new RegExp(NUM_RUN.source) // без /g: .test() с глобальным флагом врёт из-за плавающего lastIndex

// «73 с половиной тысячи» → 73500; без множителя — «73 с половиной рубля» → 73.5.
const HALF_SCALE_AMOUNT = /(\d[\d\s]*(?:[.,]\d+)?)\s+с\s+половиной(?:\s+(тыс[а-я]*|косар[яь]*|млн|лям[а-я]*|к(?![а-яa-z])))?/
function halfScaleAmount(str) {
  const m = String(str || '').match(HALF_SCALE_AMOUNT)
  if (!m) return null
  const n = Number(m[1].replace(/\s/g, '').replace(',', '.'))
  if (!Number.isFinite(n) || n < 0) return null
  return amountOf(String(n + 0.5), m[2])
}

/** Деньги из фразы: цифры/сленг + составные числительные; побеждает самое длинное совпадение. */
function findAmount(cl) {
  const candidates = []
  const half = cl.match(HALF_SCALE_AMOUNT)
  if (half) {
    const amount = halfScaleAmount(half[0])
    if (amount != null) candidates.push({ amount, raw: half[0], weight: half[0].length + 1 })
  }
  const am = cl.match(/(\d[\d\s]*(?:[.,]\d+)?|полторы|пару|одн[аоу](?![а-яa-z])|один(?![а-яa-z])|два(?![а-яa-z])|две(?![а-яa-z])|три(?![а-яa-z])|четыре(?![а-яa-z])|пять(?![а-яa-z])|шесть(?![а-яa-z])|семь(?![а-яa-z])|восемь(?![а-яa-z])|девять(?![а-яa-z])|десять(?![а-яa-z])|одиннадцать|двенадцать|тринадцать|четырнадцать|пятнадцать|шестнадцать|семнадцать|восемнадцать|девятнадцать|двадцать|тридцать|сорок|пятьдесят|шестьдесят|семьдесят|восемьдесят|девяносто|сто|сотк[ау]|полтинник)\s*(тыс[а-я]*|косар[яь]*|к|млн|лям[а-я]*)?/)
  if (am) {
    const amount = amountOf(am[1], am[2])
    if (amount != null) candidates.push({ amount, raw: am[0], weight: am[0].length })
  }
  NUM_RUN.lastIndex = 0
  for (const m of cl.matchAll(NUM_RUN)) {
    const amount = compoundAmount(m[1])
    if (amount != null) candidates.push({ amount, raw: m[0], weight: m[0].length + 0.5 })
  }
  if (!candidates.length) return null
  candidates.sort((x, y) => y.weight - x.weight)
  return candidates[0]
}

/**
 * Правила вместо нейросети: суммы с «к/тысяч», «завтра/сегодня», «в 19:00»,
 * отметки привычек по ключевым словам. Работает всегда; при наличии AI_API_KEY
 * воркер предпочитает полноценную LLM.
 */
function parseVoiceNote(text, baseISO) {
  const out = { transactions: [], events: [], habits: [], goals: [] }
  // вычищаем словесный мусор («смотри, дружище, короче, непосредственно…»)
  const norm = String(text || '').toLowerCase().replace(/ё/g, 'е').replace(FILLER, ' ').replace(/\s+/g, ' ').trim()
  if (!norm) return out
  if (!/^\d{4}-\d{2}-\d{2}$/.test(baseISO || '')) baseISO = new Date().toISOString().slice(0, 10)

  const baseDow = new Date(baseISO + 'T00:00:00').getDay()
  const DOW = [
    [/воскресень[а-я]*/, 0], [/понедельник[а-я]*/, 1], [/вторник[а-я]*/, 2], [/сред(а|у|е|ой|ы)?(?![а-я])/, 3],
    [/четверг[а-я]*/, 4], [/пятниц[а-я]*/, 5], [/суббот[а-я]*/, 6],
  ]
  const dateOf = (cl) => {
    if (/послезавтра(?![а-я])/.test(cl)) return isoAddDays(baseISO, 2)
    if (/завтра(?![а-я])/.test(cl)) return isoAddDays(baseISO, 1)
    if (/вчера(?![а-я])/.test(cl)) return isoAddDays(baseISO, -1)
    if (/сегодня(?![а-я])/.test(cl)) return baseISO
    for (const [re, dow] of DOW) {
      if (re.test(cl)) {
        let diff = dow - baseDow
        if (diff <= 0) diff += 7
        return isoAddDays(baseISO, diff)
      }
    }
    const rel = cl.match(REL_WITH_NUM)
    if (rel) {
      const n = /^\d+$/.test(rel[1]) ? Number(rel[1]) : WORD_NUM[rel[1]]
      if (Number.isFinite(n) && n > 0) return isoAddDays(baseISO, rel[2].startsWith('недел') ? n * 7 : n)
    }
    if (/через\s+неделю(?![а-я])/.test(cl)) return isoAddDays(baseISO, 7)
    const baseDate = new Date(baseISO + 'T00:00:00')
    const calendarISO = (day, month, year) => {
      let y = year || baseDate.getFullYear()
      let d = new Date(y, month - 1, day)
      if (d.getFullYear() !== y || d.getMonth() !== month - 1 || d.getDate() !== day) return null
      if (!year && d < baseDate) {
        y++
        d = new Date(y, month - 1, day)
      }
      return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
    }
    const named = cl.match(/(?<![\d.])(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)(?:\s+(\d{4}))?/)
    if (named) return calendarISO(Number(named[1]), MONTH_NUM[named[2]], named[3] ? Number(named[3]) : null)
    const numeric = cl.match(/(?<![\d.])(\d{1,2})[./](\d{1,2})(?:[./](\d{4}))?(?![\d.])/)
    if (numeric) return calendarISO(Number(numeric[1]), Number(numeric[2]), numeric[3] ? Number(numeric[3]) : null)
    return null
  }
  // все выражения дат клаузы с позициями
  const dateMatches = (cl) => {
    const out = []
    const re = new RegExp(DATE_WORDS.source, 'g')
    for (const m of cl.matchAll(re)) out.push({ i: m.index, w: m[0] })
    return out
  }
  const dateOfWord = (w) => dateOf(w) || baseISO
  /** Дата факта (трата/привычка): «сегодня» в приоритете, иначе ближайшее слово-дата; будущее запрещено —
   *  факты не ставятся на числа, которые ещё не наступили (планирование — только через график). */
  const factDate = (cl, pos) => {
    const ms = dateMatches(cl)
    let d
    if (!ms.length) d = baseISO
    else {
      // ближайшее к глаголу слово-дата (при равенстве — «сегодня»); приоритет «сегодня» убирает:
      // в слипшихся клаузах дата относится к своему глаголу, а не ко всей фразе
      let best = null
      for (const m of ms) {
        if (!best) { best = m; continue }
        const db = Math.abs(m.i - pos) - Math.abs(best.i - pos)
        if (db < 0 || (db === 0 && m.w === 'сегодня')) best = m
      }
      d = dateOfWord(best.w)
    }
    return d > baseISO ? baseISO : d
  }
  /** Дата события: ближайшее слово-дата ко времени/названию. «Вчера» не планируют —
   *  игнорируем его полностью: если других дат нет, событие ставится на сегодня. */
  const eventDate = (cl, pos) => {
    const ms = dateMatches(cl).filter((m) => m.w !== 'вчера')
    if (!ms.length) return baseISO
    let best = ms[0]
    for (const m of ms) if (Math.abs(m.i - pos) < Math.abs(best.i - pos)) best = m
    return dateOfWord(best.w)
  }

  // запятая разделяет действия, но не decimal-запятая в суммах («1,5к»);
  // союзы-перечислители тоже разделяют («завтрак в 9 а потом обед в 14», «в 9 завтрак а в 14 обед»)
  const rawClauses = norm.split(/\.(?!\d)|[!?\n;]+|,(?!\d)|\s+(?:а|и)\s+потом\s+|\s+потом\s+|\s+затем\s+|\s+а\s+(?=в\s+\d{1,2}(?::\d{2})?(?:\s*(?:утра|дня|вечера|ночи))?(?![а-я]))/).map((s) => s.trim()).filter(Boolean)
  // глубокое расщепление слипшихся клауз:
  // 1) перед денежным глаголом, если в начале событие (ключевое слово + время) — «завтра в 7 встреча с мишей потратил 500»
  // 2) по вторым и далее ключевым словам/временам — «в 21 кино завтрак в 7», «...созвон в 19 ...в 10 собеседование»
  const VERB_ANY_DEF = new RegExp(`(?<![а-яa-z])(${INCOME_WORDS.source.slice(1, -1)}|${EXPENSE_WORDS.source.slice(1, -1)})(?![а-яa-z])`)
  const VERB_ANY = new RegExp(VERB_ANY_DEF.source, 'g')
  const TIME_RE = /(?<![а-яa-z0-9])в\s+(?:\d{1,2}(?::\d{2})?|один|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать)(?:\s*(?:утра|дня|вечера|ночи))?(?![а-я])/g
  const TIME_TAIL = /в\s+(?:\d{1,2}(?::\d{2})?|один|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать)(?:\s*(?:утра|дня|вечера|ночи))?\s*$/
  const deepSplit = (cl) => {
    const splitAt = (index) => {
      const pre = cl.slice(0, index)
      const dm = pre.match(DATE_TAIL)
      const left = (dm ? pre.slice(0, pre.length - dm[0].length) : pre).trim()
      const right = (dm ? dm[1] + ' ' : '') + cl.slice(index).trim()
      return [left, right]
    }
    // Явная команда планирования в середине склеенной фразы начинает новую задачу.
    const sched = cl.match(SCHED_START)
    if (sched && sched.index > 0) return splitAt(sched.index)
    // После события может идти привычка без запятой: «встреча завтра в 10 сегодня не курил».
    const habit = cl.match(HABIT_START)
    if (habit && habit.index > 10 && EVENT_KEYWORDS.test(cl.slice(0, habit.index))) return splitAt(habit.index)
    let cut = -1
    let cutToTime = false
    VERB_ANY_DEF.lastIndex = 0
    const vm = VERB_ANY_DEF.exec(cl)
    if (vm && vm.index > 10) {
      const prefix = cl.slice(0, vm.index)
      EVENT_KEYWORDS_G.lastIndex = 0
      const eventBefore = EVENT_KEYWORDS_G.test(prefix) && /в\s+\d{1,2}(?::\d{2})?|утра|дня|вечера|ночи/.test(prefix)
      if (eventBefore || HABIT_START.test(prefix)) return splitAt(vm.index)
    }
    EVENT_KEYWORDS_G.lastIndex = 0
    const kws = [...cl.matchAll(EVENT_KEYWORDS_G)]
    TIME_RE.lastIndex = 0
    const tms = [...cl.matchAll(TIME_RE)]
    // кандидаты на рез: вторые и далее ключевые слова и времы; берём ближайший к началу
    const cands = []
    kws.slice(1).forEach((m) => cands.push({ i: m.index, kw: true }))
    tms.slice(1).forEach((m) => cands.push({ i: m.index, kw: false }))
    cands.sort((a, b) => a.i - b.i)
    if (cands.length) { cut = cands[0].i; cutToTime = !cands[0].kw }
    if (cut <= 0) return [cl]
    // рез по времени: висящее в конце левой части слово-дата тащим в правую («...обед в субботу | в 11 шопинг»)
    if (cutToTime) {
      const pre = cl.slice(0, cut)
      const dm = pre.match(DATE_TAIL)
      if (dm) return [pre.slice(0, pre.length - dm[0].length).trim(), (dm[1] + ' ' + cl.slice(cut)).trim()]
      return [pre.trim(), cl.slice(cut).trim()]
    }
    // рез по ключевому слову: тащим предшествующее время в правую часть, только если у правой своего времени нет
    // («тренировался завтра в 19 тренировка» → время к тренировке; «завтрак в 7 утра ужин в 19:30» → время остаётся у завтрака)
    const pre = cl.slice(0, cut)
    const right = cl.slice(cut)
    const tm = pre.match(TIME_TAIL)
    if (tm && !(right.match(TIME_RE) || []).length) {
      const beforeTime = pre.slice(0, pre.length - tm[0].length)
      const dm = beforeTime.match(DATE_TAIL)
      const left = (dm ? beforeTime.slice(0, beforeTime.length - dm[0].length) : beforeTime).trim()
      return [left, ((dm ? dm[1] + ' ' : '') + tm[0] + right).trim()]
    }
    return [pre.trim(), right.trim()]
  }
  const clauses = []
  {
    const queue = [...rawClauses]
    let guard = 0
    while (queue.length && guard++ < 60) {
      const cl = queue.shift()
      const parts = deepSplit(cl).filter((p) => p && p.length > 1)
      if (parts.length <= 1) clauses.push(cl)
      else queue.unshift(...parts)
    }
  }
  // Числовые токены клаузы: цифры с множителем + словесные числительные; смежные сливаем («80 тысяч» — одна сумма)
  const DIGIT_TOK = /\d[\d\s]*(?:[.,]\d+)?\s+с\s+половиной(?:\s+(?:тыс[а-я]*|косар[яь]*|млн|лям[а-я]*|к(?![а-яa-z])))?|\d[\d\s.,]*\s*(?:тыс[а-я]*|косар[яь]*|млн|лям[а-я]*|(?<![а-яa-z])к(?![а-яa-z]))?/g
  const numTokens = (cl) => {
    const toks = []
    DIGIT_TOK.lastIndex = 0
    for (const m of cl.matchAll(DIGIT_TOK)) toks.push({ i: m.index, e: m.index + m[0].length })
    NUM_RUN.lastIndex = 0
    for (const m of cl.matchAll(NUM_RUN)) toks.push({ i: m.index, e: m.index + m[0].length })
    toks.sort((a, b) => a.i - b.i)
    const merged = []
    for (const t of toks) {
      const last = merged[merged.length - 1]
      if (last && t.i - last.e <= 2 && t.i >= last.i) last.e = Math.max(last.e, t.e)
      else merged.push({ ...t })
    }
    return merged.filter((t) => t.e > t.i)
  }
  /** Значение конкретного числового токена: словесное составное или цифры с множителем. */
  const amountFromToken = (cl, t) => {
    const raw = cl.slice(t.i, t.e).trim()
    const half = halfScaleAmount(raw)
    if (half != null) return half
    const c = compoundAmount(raw)
    if (c != null) return c
    const m = raw.match(/^(\d[\d\s.,:]*)\s*(тыс[а-я]*|косар[яь]*|млн|лям[а-я]*|(?<![а-яa-z])к(?![а-яa-z]))?/)
    if (!m) return null
    // «90 000» — разделитель тысяч, одно число; «90000 20000» — два разных числа подряд, берём первое (ближайшее к глаголу)
    let digits = m[1].trim()
    const groups = digits.split(/\s+/).filter(Boolean)
    if (groups.length > 1) {
      const thousandSep = /^\d{1,3}$/.test(groups[0]) && groups.slice(1).every((g) => /^\d{3}$/.test(g))
      if (!thousandSep) digits = groups[0]
    }
    return amountOf(digits, m[2])
  }
  /** Токен — это время («в семь утра», «в 7 вечера»), а не сумма: такие не берём как деньги. */
  const isTimeToken = (cl, t) => {
    if (!/в\s+$/.test(cl.slice(Math.max(0, t.i - 2), t.i))) return false
    if (/^\s*(утра|дня|вечера|ночи)(?![а-я])/.test(cl.slice(t.e, t.e + 14))) return true
    const v = amountFromToken(cl, t)
    return v != null && v <= 12
  }
  const consumed = new Set()

  /** Комментарий к записи: хвост после «коммент(арий)», «заметка», «пометка» — до конца клаузы. */
  const noteOf = (s) => {
    const m = String(s || '').match(/(?:комментарий|коммент|заметк[а-я]*|пометк[а-я]*)\s*:?\s*(.+)$/)
    if (!m) return ''
    const note = m[1]
      .replace(/(?<![а-яa-z])в\s+\d{1,2}(?::\d{2})?\s*(утра|дня|вечера|ночи)?(?![а-я]).*$/, '')
      .replace(/\d[\d\s.,к]*\s*(?:₽|рубл[еёяюй]*|руб)?/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (note.length < 2) return ''
    return note.charAt(0).toUpperCase() + note.slice(1).slice(0, 120)
  }

  // 1) Деньги: каждый глагол со своей суммой — отдельная транзакция («купил за 1200 оплатил 900 заправил на 2500»)
  clauses.forEach((cl, idx) => {
    VERB_ANY.lastIndex = 0
    const verbs = [...cl.matchAll(VERB_ANY)].map((m) => ({ i: m.index, w: m[1] }))
    if (verbs.length) {
      const toks = numTokens(cl)
      let made = 0
      for (let v = 0; v < verbs.length && made < 5; v++) {
        const start = verbs[v].i
        const end = v + 1 < verbs.length ? verbs[v + 1].i : cl.length
        const seg = cl.slice(start, end)
        // кусок перед глаголом — только запасной источник категории («за квартиру отдал 2500»)
        const pre = v > 0 ? cl.slice(verbs[v - 1].i, start) : cl.slice(0, start)
        // сумма: первая после глагола внутри сегмента (время «в семь утра» — не сумма), иначе ближайшая перед ним
        let tok = toks.find((t) => t.i >= start && t.i < end && !isTimeToken(cl, t))
        let fromPre = false
        if (!tok) {
          const before = toks.filter((t) => t.e <= start && t.i >= (v > 0 ? verbs[v - 1].i : 0) && start - t.e <= 20 && !isTimeToken(cl, t))
          tok = before[before.length - 1]
          fromPre = !!tok
        }
        if (!tok) continue
        const amount = amountFromToken(cl, tok)
        if (amount == null) continue
        const txType = INCOME_WORDS.test(verbs[v].w) ? 'income' : 'expense'
        let category = ''
        const CATM = /(?<![а-яa-z])(?:на|за)\s+([а-яa-z]+(?:\s+[а-яa-z]+)?)/
        // запасной pre — только если сумма взята из куска перед глаголом («за квартиру отдал 2500»)
        const catM = seg.match(CATM) || (fromPre ? pre.match(CATM) : null)
        if (catM && !NUM_RUN_TEST.test(catM[1]) && !/\d/.test(catM[1]) && !DATE_WORDS.test(catM[1])) category = catM[1]
        else {
          let rest = seg
            .replace(cl.slice(tok.i, tok.e), ' ')
            .replace(new RegExp(`(?<![а-яa-z])${verbs[v].w}(?![а-яa-z])`), ' ')
            .replace(/(?<![а-яa-z])(и|а|их|них|из|сегодня|завтра|вчера|послезавтра|утром|днем|вечером)(?![а-яa-z])/g, ' ')
            .replace(/\d[\d\s.,к]*/g, ' ')
            .replace(/(?<![а-яa-z])рубл[еёяюй]*|руб(?![а-яa-z])|тыс[а-я]*/g, ' ')
            .replace(/(?<![а-яa-z])(?:комментарий|коммент|заметк[а-я]*|пометк[а-я]*)\s*:?.*$/g, ' ')
          category = rest.replace(/\s+/g, ' ').trim()
        }
        category = category.replace(/^(и|а|на|за|по|для)(?![а-яa-z])\s*/, '').replace(/\s+(и|а|на|за|сегодня|завтра|вчера|послезавтра|руб[а-я]*|₽)$/, '').trim().slice(0, 40)
        category = category.replace(/\s+(комментарий|коммент|заметк[а-я]*|пометк[а-я]*)$/i, '').trim()
        // Приклеенная команда планирования не входит в категорию траты («другу … поставь в график …» → «другу»).
        category = category.replace(/\s+(?:поставь|поставьте|добавь|добавьте|запланируй|запланируйте|запланировать|назначь|назначьте|запиши|запишите)(?=\s|$).*$/i, '').trim()
        // обрезка хвоста события, приклеенного без запятой («машину на в утра бассейн» → «машину на»)
        category = category.replace(/(?<![а-яa-z])в\s+\d{1,2}(?::\d{2})?.*$/, '').replace(/\s+в\s+(утра|дня|вечера|ночи).*$/, '').trim()
        if (/\s+(на|за|по|в|с)$/.test(category)) category = category.replace(/\s+\S+$/, '').trim()
        if (!category) {
          const noun = seg.match(EXPENSE_NOUNS) || seg.match(INCOME_NOUNS)
          category = noun ? noun[0] : ''
        }
        if (!category) category = txType === 'income' ? 'Доход' : 'Прочее'
        out.transactions.push({
          type: txType,
          amount,
          category: category.charAt(0).toUpperCase() + category.slice(1),
          date: factDate(cl, start),
          note: noteOf(seg),
        })
        made++
      }
      if (made) consumed.add(idx)
      return
    }
    // без глагола: достаточно существительного + суммы («за квартиру 15к», «сотку на метро»)
    // но клауза со временем («в 9 утра», «в 14:00») — это планирование, деньги из неё не достаём
    if (/(?<![а-яa-z])в\s+\d{1,2}(?::\d{2})?\s*(утра|дня|вечера|ночи)?(?![а-я])/.test(cl)) return
    let txType = null
    if (EXPENSE_NOUNS.test(cl)) txType = 'expense'
    else if (INCOME_NOUNS.test(cl)) txType = 'income'
    if (!txType) return
    const found = findAmount(cl)
    if (!found) return
    const { amount, raw: amRaw } = found
    let category = ''
    const catM = cl.match(/(?<![а-яa-z])(?:на|за)\s+([а-яa-z]+(?:\s+[а-яa-z]+)?)/)
    if (catM && !NUM_RUN_TEST.test(catM[1])) category = catM[1]
    else {
      let rest = cl.replace(amRaw, ' ')
      rest = rest.replace(/(?<![а-яa-z])(и|а|их|них|из|сегодня|завтра|вчера|послезавтра|утром|днем|вечером)(?![а-яa-z])/g, ' ').replace(/\d[\d\s.,к]*/g, ' ').replace(/(?<![а-яa-z])рубл[еёяюй]*|руб(?![а-яa-z])|тыс[а-я]*/g, ' ')
      category = rest.replace(/\s+/g, ' ').trim()
    }
    category = category.trim().replace(/^(и|а|на|за|по|для)(?![а-яa-z])\s*/, '').replace(/\s+(и|а|на|за|сегодня|завтра|вчера|послезавтра|руб[а-я]*|₽)$/, '').trim().slice(0, 40)
    category = category.replace(/\s+(комментарий|коммент|заметк[а-я]*|пометк[а-я]*)$/i, '').trim()
    if (!category) {
      const noun = cl.match(EXPENSE_NOUNS) || cl.match(INCOME_NOUNS)
      category = noun ? noun[0] : ''
    }
    if (!category) category = txType === 'income' ? 'Доход' : 'Прочее'
    out.transactions.push({
      type: txType,
      amount,
      category: category.charAt(0).toUpperCase() + category.slice(1),
      date: factDate(cl, 0),
      note: noteOf(cl),
    })
    consumed.add(idx)
  })

  // 2) Цели (на подушку / отложил)
  clauses.forEach((cl, idx) => {
    const gm = cl.match(/(\d[\d\s]*(?:[.,]\d+)?|полторы|пару|два|две|три|четыре|пять|десять)\s*(тыс[а-я]*|к|млн)?\s*(?:руб[а-я]*)?\s*(?:на|в)\s+(подушк|накоплени)/)
    const om = cl.match(/отложил[а]?\s+(\d[\d\s]*(?:[.,]\d+)?)\s*(тыс[а-я]*|к)?/)
    const m = gm || om
    if (!m) return
    const amount = amountOf(m[1], m[2])
    if (amount == null) return
    out.goals.push({ title: 'Подушка безопасности', add: amount })
    consumed.add(idx)
  })

  // 3) Привычки — только явное выполнение
  const habitIdx = new Set()
  const HABIT_RULES = [
    { name: 'Год без алкоголя', re: /(не пил(?![а-я])|не выпил(?![а-я])|не выпила(?![а-я])|без алкогол|алкоголя не было|трезвый день|трезвый вечер|трезвая(?![а-я]))/ },
    { name: 'Бросаю никотин', re: /(не курил(?![а-я])|не курила(?![а-я])|без никотин|никотина не было|без вейпа|не вейпил(?![а-я])|не вейпила(?![а-я]))/ },
    { name: '2 литра воды', re: /((выпил|выпила|выпили).{0,20}(воды|воду)|норма воды|2 литра воды|два литра воды)/ },
    { name: 'Приём БАДов', re: /((принял|приняла|приняли)\s+(бад|витамин)|(принял|приняла)\s+витамины)/ },
    { name: 'Чтение 20 минут', re: /(почитал(?![а-я])|прочитал(?![а-я])|почитала(?![а-я])|прочитала(?![а-я])|дочитал(?![а-я])|дочитала(?![а-я])|почитал книгу|прочитал книгу|читал книгу|читала книгу|почитывал(?![а-я]))/ },
    { name: 'Спорт', re: /(позанимал|потренировал|тренировал[аи]?ся|тренировал(?![а-я])|сходил в зал|сходила в зал|сходил на тренировк|сходила на тренировк|пробежал(?![а-я])|пробежала(?![а-я])|подтягивался|присед|погонял)/ },
  ]
  clauses.forEach((cl, idx) => {
    for (const rule of HABIT_RULES) {
      rule.re.lastIndex = 0
      const hm = rule.re.exec(cl)
      if (hm) {
        // дата — ближайшая к началу привычки (слово-дата перед глаголом принадлежит ей)
        out.habits.push({ name: rule.name, date: factDate(cl, hm.index) })
        habitIdx.add(idx)
      }
    }
  })

  // 4) События: нужны (время или дата) и (время или ключевое слово) — «обед в 13», «завтра встреча», но не «вчера» само по себе
  const HABIT_JUNK = /^(зал|спорт|книг[а-я]*|воды|воду|никотин[а-я]*|алкогол[а-я]*|вейп[а-я]*|витамин[а-я]*|бад[а-я]*|пробеж[а-я]*|тренировк[а-я]*|почитал[а-я]*|прочитал[а-я]*|позанимал[а-я]*|медитир[а-я]*|почитывал[а-я]*)$/
  clauses.forEach((cl, idx) => {
    const t = timeOf(cl)
    const hasKeyword = EVENT_KEYWORDS.test(cl)
    // привычка/деньги в этой клаузе не мешают событию, если это явное планирование (и время, и ключевое слово)
    if (habitIdx.has(idx) && !(t && hasKeyword)) return
    const d = dateOf(cl)
    if (consumed.has(idx) && !(t && hasKeyword)) return
    if (!t && !d) return
    if (!t && !hasKeyword) return
    if (/^(потратил|потратила|заработал|заработала|пришло|получил|получила|отложил|отложила)/.test(cl)) return
    let title = cl
      .replace(DATE_WORDS_G, ' ')
      .replace(/(?<![а-яa-z0-9])в\s+(?:\d{1,2}|один|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать)(?:[:.]\d{2})?\s*(утра|дня|вечера|ночи)?/, ' ')
      .replace(LEAD_FILLER, '')
      // суммы и валюта не входят в название («90000 потратил на такси 1522 рубля поставь обед» → без цифр)
      .replace(/(?<![а-яa-z0-9])\d[\d:.,]*\s*(?:тыс[а-я]*|косар[яь]*|млн|лям[а-я]*|[кk])?\s*(?:₽|рубл[еёяюй]*|руб)?(?![а-яa-z0-9])/g, ' ')
      .replace(/(?<![а-яa-z0-9])(рубл[еёяюй]*|руб|тыс[а-я]*|косар[яь]*|млн|полтинник|сотк[а-я]*)(?![а-яa-z0-9])/g, ' ')
      // словесные числительные — тоже не часть названия («потратил триста тысяч на продукты завтрак» → без «триста тысяч»)
      .replace(NUM_RUN, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    title = title.replace(/^(на|в|к|по)\s+/, '').trim()
    // глагол в начале названия («тренировался завтра в 19 тренировка» → «тренировка»)
    while (title) {
      const w = title.split(' ')[0]
      if (w.length > 3 && /(лся|лась|лись|л|ла|ло|ли)$/i.test(w)) title = title.slice(w.length).trim()
      else break
    }
    title = title.replace(/^(на|в|к|по|с|у|за)\s+/, '').trim()
    // глаголы планирования в начале («поставь обед» → «обед»)
    title = title.replace(/^(поставь|поставьте|добавь|добавьте|запланируй|запланируйте|запланировать|назначь|назначьте|внеси|внесите|запиши|запишите)\s+/, '').trim()
    title = title.replace(/^(был|была|было|были)\s+/, '').trim()
    if (!title || title.length < 2) return
    const MONEY_TAIL = /^\d+$|^(рубл[а-я]*|руб|тыс[а-я]*|полтинник|сотк[а-я]*)$/
    const SCHED_VERB = /^(поставь|поставьте|добавь|добавьте|запланируй|запланируйте|запланировать|назначь|назначьте|внеси|внесите|запиши|запишите)$/
    // слипшийся остаток — вырезаем окно вокруг ключевого слова события
    VERB_ANY.lastIndex = 0
    NUM_RUN.lastIndex = 0
    const needWindow = title.split(' ').length > 8 || VERB_ANY.test(title) || NUM_RUN.test(title)
      || title.split(' ').some((w) => SCHED_VERB.test(w))
      || title.split(' ').some((w) => HABIT_JUNK.test(w))
      || HABIT_RULES.some((r) => { r.re.lastIndex = 0; return r.re.test(title) })
    if (needWindow) {
      // берём ПОСЛЕДНЕЕ ключевое слово («тренировался завтра в 19 тренировка» → окно вокруг «тренировка», а не «тренировался»)
      let kw = null
      for (const m of title.matchAll(EVENT_KEYWORDS_G)) kw = m
      if (!kw) return
      const before = title.slice(0, kw.index).trim().split(' ').filter(Boolean)
      const after = title.slice(kw.index).trim().split(' ').filter(Boolean)
      // точки среза: последняя сумма/валюта, глагол планирования или хвост привычки («сходил в зал ужин» → «ужин»)
      let cutIdx = -1
      before.forEach((w, i) => {
        const lw = w.toLowerCase()
        if (MONEY_TAIL.test(lw) || SCHED_VERB.test(lw) || HABIT_JUNK.test(lw)) cutIdx = i
      })
      let head
      // после любой точки среза всё до ключевого слова — мусор, не берём ничего
      if (cutIdx >= 0) head = []
      // без точки среза длинный «хвост» — мусор, слово перед ключевым не берём; короткий — берём (прилагательное/имя)
      else head = before.length <= 2 ? before.slice(-1) : []
      // предлоги не бывают заголовком («вечера созвон» → «созвон»)
      head = head.filter((w) => !/^(в|на|за|по|с|у|к|и|а)$/.test(w.toLowerCase()))
      const win = [...head, ...after].slice(0, 6)
      title = win.join(' ').trim()
    }
    title = title.replace(/\s+(?:на|в|к|по|с|у|за)$/, '').trim()
    if (title.split(' ').length > 8) return
    if (!/[а-яa-z]/.test(title)) return
    // Название события — в именительном падеже: «встречу с Максимом» → «Встреча с Максимом».
    title = title.replace(/^(?:встречу|встречи|встрече|встречей|встечу|встечи)(?=\s|$)/, 'встреча')
    // первая буква всегда заглавная; после персональных предлогов (с/у/к) — тоже («встреча с мишей» → «Встреча с Мишей»)
    const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1)
    const words = title.split(' ')
    const titleCap = words
      .map((w, i) => (i === 0 || /^(с|у|к)$/.test(words[i - 1] || '')) && w.length > 1 ? cap(w) : w)
      .join(' ')
    // дата события — ближайшая к слову-времени; будущее разрешено (это планирование)
    const tm = cl.match(/(?<![а-яa-z0-9])в\s+(?:\d{1,2}|один|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать)/)
    out.events.push({
      title: titleCap,
      date: t && tm ? eventDate(cl, tm.index) : eventDate(cl, 0),
      start: t || null,
      end: t ? addHour(t) : null,
    })
  })

  // 5) Жёсткий лимит: не больше 7 задач за раз (лишнее обрезаем с конца)
  const LIMIT = 7
  while (out.transactions.length + out.events.length + out.habits.length + out.goals.length > LIMIT) {
    if (out.goals.length) out.goals.pop()
    else if (out.habits.length) out.habits.pop()
    else if (out.events.length) out.events.pop()
    else out.transactions.pop()
  }

  return out
}


/* ---------- Tribute: платежи, доступ, конфигурация ---------- */

const PLAN_RANK = { lite: 1, pro: 2 }

/** Продлевает платный доступ: base = max(сейчас, текущий until). */
async function grantPlan(env, tgId, plan, days, untilIso) {
  const t = Date.now()
  const exRaw = await env.BFA.get(`sub:${tgId}`)
  let ex = null
  try { ex = exRaw ? JSON.parse(exRaw) : null } catch { ex = null }
  const base = ex && new Date(ex.until).getTime() > t ? new Date(ex.until).getTime() : t
  let until = new Date(base + days * 864e5).toISOString()
  if (untilIso && !Number.isNaN(new Date(untilIso).getTime()) && new Date(untilIso).getTime() > new Date(until).getTime()) until = new Date(untilIso).toISOString()
  const plan2 = ex && (PLAN_RANK[ex.plan] || 0) > (PLAN_RANK[plan] || 0) && new Date(ex.until).getTime() > t ? ex.plan : plan
  await env.BFA.put(`sub:${tgId}`, JSON.stringify({ plan: plan2, until }))
  return { plan: plan2, until }
}

async function loadTrbMap(env) {
  try {
    const raw = await env.BFA.get('cfg:trbmap')
    const m = raw ? JSON.parse(raw) : {}
    return { products: m.products || {}, subscriptions: m.subscriptions || {} }
  } catch {
    return { products: {}, subscriptions: {} }
  }
}

async function handleTributeEvent(env, event) {
  const p = event.payload || {}
  const tgId = String(p.telegram_user_id || '')
  if (!tgId) return
  const map = await loadTrbMap(env)

  if (event.name === 'new_digital_product') {
    const purchaseId = String(p.purchase_id || p.transaction_id || '')
    if (!purchaseId) return
    const cfg = map.products[String(p.product_id)]
    if (!cfg || !['lite', 'pro'].includes(cfg.plan)) return
    const days = Number(cfg.days)
    if (!Number.isFinite(days) || days <= 0 || days > 3660) return
    const payKey = `pay:${tgId}:${purchaseId}`
    const existing = await env.BFA.get(payKey)
    if (!existing) {
      const grant = await grantPlan(env, tgId, cfg.plan, days)
      await env.BFA.put(payKey, JSON.stringify({
        id: purchaseId, productId: p.product_id, name: p.product_name || 'Цифровой товар',
        amount: typeof p.amount === 'number' ? p.amount / 100 : null, currency: p.currency || '', date: today(), status: 'ok',
      }))
      await tgSendMessage(env.BOT_TOKEN, tgId, [
        `✅ Оплата получена: ${p.product_name || 'доступ к ByteFace Academy'}`,
        `Тариф ${grant.plan === 'pro' ? 'Pro' : 'Lite'} активен до ${new Date(grant.until).toLocaleDateString('ru-RU')}.`,
        '',
        'Открыть кабинет: https://bytefaceai.github.io/byteface-academy/',
      ].join('\n'))
    }
    return
  }

  if (event.name === 'digital_product_refunded') {
    const purchaseId = String(p.purchase_id || '')
    const payKey = `pay:${tgId}:${purchaseId}`
    const raw = await env.BFA.get(payKey)
    if (raw) {
      try {
        const rec = JSON.parse(raw)
        await env.BFA.put(payKey, JSON.stringify({ ...rec, status: 'refunded' }))
      } catch { /* помечаем битое как возврат */ await env.BFA.put(payKey, JSON.stringify({ id: purchaseId, status: 'refunded' })) }
    }
    await env.BFA.put(`sub:${tgId}`, JSON.stringify({ plan: 'lite', until: new Date().toISOString() }))
    await tgSendMessage(env.BOT_TOKEN, tgId, 'Платёж возвращён, доступ остановлен. Вопросы: поддержка ByteFace Academy.')
    return
  }

  if (event.name === 'new_subscription' || event.name === 'renewed_subscription') {
    // маппинг по period_id точнее (разные длительности), fallback — по subscription_id
    const cfg = map.subscriptions[String(p.period_id)] || map.subscriptions[String(p.subscription_id)]
    const days = Number(cfg?.days || 30)
    if (!cfg || !['lite', 'pro'].includes(cfg.plan) || !Number.isFinite(days) || days <= 0 || days > 3660) return
    const subscriptionId = String(p.subscription_id || '')
    if (!subscriptionId) return
    // Проверяем дедупликацию ДО продления: повторная доставка не должна добавлять дни.
    const eventIdentity = String(event.created_at || event.id || p.payment_id || '')
    if (!eventIdentity) return
    const stamp = eventIdentity.replace(/[^\d]/g, '').slice(0, 14) || (await sha256hex(eventIdentity)).slice(0, 20)
    const payKey = `pay:${tgId}:sub${subscriptionId}_${stamp}`
    if (await env.BFA.get(payKey)) return
    const grant = await grantPlan(env, tgId, cfg.plan, days, p.expires_at)
    await env.BFA.put(payKey, JSON.stringify({
      id: `sub${subscriptionId}_${stamp}`,
      productId: p.subscription_id,
      name: p.subscription_name || 'Подписка ByteFace Academy',
      amount: typeof p.amount === 'number' ? p.amount / 100 : null,
      currency: p.currency || '', date: today(), status: 'ok',
    }))
    if (event.name === 'new_subscription') {
      await tgSendMessage(env.BOT_TOKEN, tgId, [
        `✅ Подписка оформлена: ${p.subscription_name || 'ByteFace Academy'}`,
        `Тариф ${grant.plan === 'pro' ? 'Pro' : 'Lite'} активен до ${new Date(grant.until).toLocaleDateString('ru-RU')}.`,
        '',
        'Открыть кабинет: https://bytefaceai.github.io/byteface-academy/',
      ].join('\n'))
    }
    return
  }

  if (event.name === 'cancelled_subscription') {
    const until = p.expires_at && !Number.isNaN(new Date(p.expires_at).getTime()) ? new Date(p.expires_at).toISOString() : new Date().toISOString()
    const exRaw = await env.BFA.get(`sub:${tgId}`)
    let plan = 'lite'
    try { if (exRaw) plan = JSON.parse(exRaw).plan || 'lite' } catch { /* дефолт */ }
    await env.BFA.put(`sub:${tgId}`, JSON.stringify({ plan, until }))
  }
}

export default {
  async fetch(request, env) {
    try {
      return await handleRequest(request, env)
    } catch (e) {
      console.error('Worker request failed', e)
      return new Response(JSON.stringify({ ok: false, error: 'internal error' }), {
        status: 500,
        headers: corsHeaders(request.headers.get('Origin') || ''),
      })
    }
  },
}

async function handleRequest(request, env) {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin') || ''
    const cors = corsHeaders(origin)

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })

    if (url.pathname === '/api/verify' && request.method === 'POST') {
      const body = await readJson(request)
      if (!body) return new Response(JSON.stringify({ ok: false, error: 'bad json' }), { status: 400, headers: cors })
      const checked = await verifiedTelegramIdentity(body, env)
      if (!checked) return new Response(JSON.stringify({ ok: false }), { status: 403, headers: cors })
      const user = publicTelegramProfile(checked)
      return new Response(JSON.stringify({ ok: true, id: checked.id, user }), { status: 200, headers: cors })
    }

    if (url.pathname === '/api/key' && request.method === 'POST') {
      const body = await readJson(request)
      if (!body) return new Response(JSON.stringify({ ok: false, error: 'bad json' }), { status: 400, headers: cors })
      const checked = await verifiedTelegramIdentity(body, env)
      if (!checked) return new Response(JSON.stringify({ ok: false }), { status: 403, headers: cors })
      const tgId = String(checked.id)
      const existing = await env.BFA.get(`key:${tgId}`)
      const key = existing || (await sha256hex(crypto.randomUUID() + tgId)).slice(0, 24)
      await env.BFA.put(`key:${tgId}`, key)
      await env.BFA.put(`bykey:${key}`, tgId)
      return new Response(JSON.stringify({ ok: true, key }), { status: 200, headers: cors })
    }

    if (url.pathname === '/api/register' && request.method === 'POST') {
      const body = await readJson(request)
      if (!body) return new Response(JSON.stringify({ ok: false, error: 'bad json' }), { status: 400, headers: cors })
      const checked = await verifiedTelegramIdentity(body, env)
      if (!checked) return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), { status: 403, headers: cors })

      const tgId = String(checked.id)
      const tg = publicTelegramProfile(checked)
      const profile = {
        name: [tg.first_name, tg.last_name].filter(Boolean).join(' ').trim() || tg.username || `Пользователь ${tgId}`,
        username: tg.username || '',
        photoUrl: tg.photo_url || '',
      }
      const nowIso = new Date().toISOString()
      let rec = { tgId, ...profile, registeredAt: nowIso, lastLoginAt: nowIso, verified: true }
      const existingRaw = await env.BFA.get(`user:${tgId}`)
      if (existingRaw) {
        try {
          const ex = JSON.parse(existingRaw)
          rec = { ...ex, ...profile, lastLoginAt: nowIso, verified: true }
        } catch { /* перезаписываем битую запись */ }
      }
      await env.BFA.put(`user:${tgId}`, JSON.stringify(rec))
      return new Response(JSON.stringify({ ok: true, verified: true }), { status: 200, headers: cors })
    }

    if (url.pathname === '/api/users' && request.method === 'GET') {
      if (!isAdmin(request, env)) {
        return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), { status: 401, headers: cors })
      }
      const list = await env.BFA.list({ prefix: 'user:' })
      const users = []
      for (const item of list.keys) {
        const raw = await env.BFA.get(item.name)
        if (raw) { try { users.push(JSON.parse(raw)) } catch { /* пропускаем битое */ } }
      }
      users.sort((a, b) => String(b.lastLoginAt || '').localeCompare(String(a.lastLoginAt || '')))
      return new Response(JSON.stringify({ ok: true, users }), { status: 200, headers: cors })
    }

    if (url.pathname === `/webhook/tribute/${env.TRB_SECRET || ''}` && request.method === 'POST') {
      if (!env.TRB_API_KEY || !env.TRB_SECRET) {
        return new Response(JSON.stringify({ ok: false, error: 'tribute not configured' }), { status: 503, headers: cors })
      }
      const raw = await request.text()
      if (new TextEncoder().encode(raw).byteLength > 65536) {
        return new Response(JSON.stringify({ ok: false, error: 'payload too large' }), { status: 413, headers: cors })
      }
      const sig = String(request.headers.get('trbt-signature') || '').toLowerCase()
      const calc = await hmacSha256hex(new TextEncoder().encode(env.TRB_API_KEY), raw)
      if (!safeEqual(sig, calc.toLowerCase())) {
        return new Response(JSON.stringify({ ok: false, error: 'bad signature' }), { status: 401, headers: cors })
      }
      let event = null
      try { event = JSON.parse(raw) } catch { /* ниже 400 */ }
      if (!event || typeof event !== 'object' || Array.isArray(event)) {
        return new Response(JSON.stringify({ ok: false, error: 'bad payload' }), { status: 400, headers: cors })
      }
      // Принимаем любой JSON-объект: тестовые/пустые события — 200, известные с name+payload — обрабатываем
      if (typeof event.name !== 'string' || !event.payload || typeof event.payload !== 'object') {
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200, headers: cors })
      }
      await handleTributeEvent(env, event)
      return new Response(JSON.stringify({ status: 'ok' }), { status: 200, headers: cors })
    }

    if (url.pathname === '/api/paylinks' && request.method === 'GET') {
      const raw = await env.BFA.get('cfg:paylinks')
      let links = {}
      try { links = raw ? JSON.parse(raw) : {} } catch { links = {} }
      return new Response(JSON.stringify({ ok: true, links }), { status: 200, headers: cors })
    }

    if (url.pathname === '/api/entitlement' && request.method === 'GET') {
      const key = bearerKey(request)
      const tgId = key ? await env.BFA.get(`bykey:${key}`) : null
      if (!tgId) return new Response(JSON.stringify({ ok: false, error: 'bad key' }), { status: 403, headers: cors })
      let entitlement = null
      const subRaw = await env.BFA.get(`sub:${tgId}`)
      try { entitlement = subRaw ? JSON.parse(subRaw) : null } catch { entitlement = null }
      const list = await env.BFA.list({ prefix: `pay:${tgId}:` })
      const payments = []
      for (const item of list.keys.slice(-20)) {
        const raw = await env.BFA.get(item.name)
        if (raw) { try { payments.push(JSON.parse(raw)) } catch { /* пропускаем битое */ } }
      }
      payments.sort((a, b) => String(b.date).localeCompare(String(a.date)))
      return new Response(JSON.stringify({ ok: true, entitlement, payments: payments.slice(0, 10) }), { status: 200, headers: cors })
    }

    if (url.pathname === '/api/config' && request.method === 'POST') {
      if (!isAdmin(request, env)) {
        return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), { status: 401, headers: cors })
      }
      const body = await readJson(request)
      if (!body) return new Response(JSON.stringify({ ok: false, error: 'bad json' }), { status: 400, headers: cors })
      if (body.paylinks && typeof body.paylinks === 'object') {
        await env.BFA.put('cfg:paylinks', JSON.stringify(body.paylinks))
      }
      if (body.trbmap && typeof body.trbmap === 'object') {
        await env.BFA.put('cfg:trbmap', JSON.stringify(body.trbmap))
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: cors })
    }

    if (url.pathname === '/api/tx') {
      const key = bearerKey(request)
      const tgId = key ? await env.BFA.get(`bykey:${key}`) : null
      if (!tgId) return new Response(JSON.stringify({ ok: false, error: 'bad key' }), { status: 403, headers: cors })

      if (request.method === 'GET') {
        const list = await env.BFA.list({ prefix: `tx:${tgId}:` })
        const txs = []
        for (const item of list.keys) {
          const raw = await env.BFA.get(item.name)
          if (raw) { try { txs.push(JSON.parse(raw)) } catch { /* пропускаем битое */ } }
        }
        txs.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
        return new Response(JSON.stringify({ ok: true, txs }), { status: 200, headers: cors })
      }

      if (request.method === 'POST') {
        const body = await readJson(request)
        if (!body) return new Response(JSON.stringify({ ok: false, error: 'bad json' }), { status: 400, headers: cors })
        const amount = Math.round(Number(body.amount) * 100) / 100
        if (!amount || amount <= 0 || amount > 1e9) return new Response(JSON.stringify({ ok: false, error: 'bad amount' }), { status: 400, headers: cors })
        if (!['income', 'expense'].includes(body.type)) return new Response(JSON.stringify({ ok: false, error: 'bad type' }), { status: 400, headers: cors })
        const tx = {
          id: crypto.randomUUID(),
          type: body.type,
          amount,
          category: String(body.category || 'Прочее').slice(0, 60),
          date: /^\d{4}-\d{2}-\d{2}$/.test(body.date || '') ? body.date : today(),
          note: String(body.note || '').slice(0, 120),
        }
        await env.BFA.put(`tx:${tgId}:${tx.id}`, JSON.stringify(tx))
        return new Response(JSON.stringify({ ok: true, tx }), { status: 200, headers: cors })
      }

      if (request.method === 'DELETE') {
        const id = String(url.searchParams.get('id') || '').slice(0, 80)
        if (!id) return new Response(JSON.stringify({ ok: false }), { status: 400, headers: cors })
        await env.BFA.delete(`tx:${tgId}:${id}`)
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: cors })
      }
    }

    if (url.pathname === '/api/ai' && request.method === 'POST') {
      const body = await readJson(request)
      if (!body) return new Response(JSON.stringify({ ok: false, error: 'bad json' }), { status: 400, headers: cors })
      const key = bearerKey(request)
      const text = String(body.text || '').trim().slice(0, 2000)
      const tgId = key ? await env.BFA.get(`bykey:${key}`) : null
      if (!tgId) return new Response(JSON.stringify({ ok: false, error: 'bad key' }), { status: 403, headers: cors })
      if (text.length < 2) return new Response(JSON.stringify({ ok: false, error: 'no text' }), { status: 400, headers: cors })
      // Лимит: с LLM — 30 запросов в сутки, на встроенном движке — 100 (он бесплатный)
      const hasLLM = Boolean(env.AI_API_KEY)
      const limit = hasLLM ? 30 : 100
      const rlName = `ai:${tgId}:${today()}`
      let used = 0
      try { const rlRaw = await env.BFA.get(rlName); used = rlRaw ? (JSON.parse(rlRaw).n || 0) : 0 } catch { used = 0 }
      if (used >= limit) {
        return new Response(JSON.stringify({ ok: false, error: 'limit', message: `Лимит голосового агента на сегодня исчерпан (${limit} запросов в сутки).` }), { status: 429, headers: cors })
      }

      // Без ключа ИИ — встроенный распознаватель, работает сразу
      if (!hasLLM) {
        const local = parseVoiceNote(text, today())
        await env.BFA.put(rlName, JSON.stringify({ n: used + 1 }), { expirationTtl: 172800 })
        return new Response(JSON.stringify({ ok: true, engine: 'local', ...local }), { status: 200, headers: cors })
      }

      const systemPrompt = [
        'Ты — голосовой помощник личного кабинета ByteFace Academy. Пользователь надиктовал заметку о своём дне на русском.',
        `Сегодня: ${today()} (дата в формате ГГГГ-ММ-ДД). «Сегодня» = ${today()}. «Вчера» = день на 1 раньше, «завтра» = день на 1 позже.`,
        'Извлеки из текста действия и верни СТРОГО один JSON-объект без пояснений и без markdown-оград вида ```.',
        'Схема:',
        '{',
        '  "transactions": [ { "type": "income|expense", "amount": число, "category": "короткая категория", "date": "ГГГГ-ММ-ДД", "note": "краткое уточнение" } ],',
        '  "events": [ { "title": "название", "date": "ГГГГ-ММ-ДД", "start": "ЧЧ:ММ", "end": "ЧЧ:ММ" } ],',
        '  "habits": [ { "name": "название привычки", "date": "ГГГГ-ММ-ДД" } ],',
        '  "goals": [ { "title": "название годовой цели", "add": число } ]',
        '}',
        'Правила:',
        '- Суммы: переводи «30к» в 30000, «полторы тысячи» в 1500, «73 с половиной тысячи» в 73500. Только числа, без валютных символов.',
        '- type income = заработал/пришло/доход, expense = потратил/купил/расход. Без плюсов и минусов в amount.',
        '- Названия событий пиши в именительном падеже: «Встреча с Максимом», а не «Встречу с Максимом».',
        '- Если время события не сказано — start "10:00", end "11:00". Ночные смены: end может быть раньше start (следующий день) — это нормально.',
        '- habits: только если человек явно сообщает, что выполнил привычку (позанимался спортом, выпил 2л воды, не курил).',
        '- goals.add: сумма, которую пользователь хочет зачислить на годовую цель, только если прозвучала.',
        '- Если действий нет — верни пустые массивы. Ничего не выдумывай.',
      ].join('\n')

      let llmRes
      const aiBase = (env.AI_API_BASE || 'https://api.groq.com/openai/v1').replace(/\/$/, '')
      const aiModel = env.AI_MODEL || 'llama-3.3-70b-versatile'
      try {
        llmRes = await fetch(`${aiBase}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.AI_API_KEY}` },
          body: JSON.stringify({
            model: aiModel,
            temperature: 0.2,
            max_tokens: 1500,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: text },
            ],
          }),
        })
      } catch (e) {
        console.error('LLM network request failed', e)
        return new Response(JSON.stringify({ ok: false, error: 'llm network' }), { status: 502, headers: cors })
      }
      if (!llmRes.ok) {
        console.error('LLM upstream error', llmRes.status)
        return new Response(JSON.stringify({ ok: false, error: `llm ${llmRes.status}` }), { status: 502, headers: cors })
      }
      const llmData = await llmRes.json().catch(() => null)
      const content = String(llmData?.choices?.[0]?.message?.content || '')
      let parsed = null
      try {
        parsed = JSON.parse(content.replace(/```(?:json)?/gi, '').trim())
      } catch {
        console.error('LLM returned invalid JSON')
        return new Response(JSON.stringify({ ok: false, error: 'bad json from model' }), { status: 502, headers: cors })
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return new Response(JSON.stringify({ ok: false, error: 'not an object' }), { status: 502, headers: cors })
      }

      // Санитизация: только данные пользователя, жёсткие лимиты
      const isoDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : today())
      const hm = (v) => (/^\d{1,2}:\d{2}$/.test(String(v || '')) ? String(v).padStart(5, '0') : null)
      const num = (v, min, max) => { const n = Math.round(Number(v) * 100) / 100; return Number.isFinite(n) && n >= min && n <= max ? n : null }

      const transactions = (Array.isArray(parsed.transactions) ? parsed.transactions : []).slice(0, 20).map((t) => {
        if (!t || typeof t !== 'object') return null
        const amount = num(t.amount, 0.01, 1e9)
        if (amount == null || !['income', 'expense'].includes(t.type)) return null
        return {
          type: t.type, amount,
          category: String(t.category || 'Прочее').trim().slice(0, 60) || 'Прочее',
          date: isoDate(t.date),
          note: String(t.note || '').trim().slice(0, 120),
        }
      }).filter(Boolean)

      const events = (Array.isArray(parsed.events) ? parsed.events : []).slice(0, 20).map((e) => {
        if (!e || typeof e !== 'object') return null
        const title = String(e.title || '').trim().slice(0, 80)
        if (!title) return null
        return { title, date: isoDate(e.date), start: hm(e.start) || '10:00', end: hm(e.end) || '11:00' }
      }).filter(Boolean)

      const habits = (Array.isArray(parsed.habits) ? parsed.habits : []).slice(0, 20).map((h) => {
        if (!h || typeof h !== 'object') return null
        const name = String(h.name || '').trim().slice(0, 60)
        if (!name) return null
        return { name, date: isoDate(h.date) }
      }).filter(Boolean)

      const goals = (Array.isArray(parsed.goals) ? parsed.goals : []).slice(0, 10).map((g) => {
        if (!g || typeof g !== 'object') return null
        const title = String(g.title || '').trim().slice(0, 80)
        const add = num(g.add, 0, 1e9)
        if (!title || add == null) return null
        return { title, add }
      }).filter(Boolean)

      await env.BFA.put(rlName, JSON.stringify({ n: used + 1 }), { expirationTtl: 172800 })
      return new Response(JSON.stringify({ ok: true, engine: 'llm', transactions, events, habits, goals }), { status: 200, headers: cors })
    }

    if (url.pathname === `/webhook/${env.WEBHOOK_SECRET || ''}` && request.method === 'POST') {
      if (!env.WEBHOOK_SECRET || !env.BOT_TOKEN) {
        return new Response(JSON.stringify({ ok: false, error: 'telegram not configured' }), { status: 503, headers: cors })
      }
      const update = await readJson(request, 65536)
      if (!update) return new Response(JSON.stringify({ ok: false, error: 'bad json' }), { status: 400, headers: cors })
      const msg = update.message || update.edited_message
      if (msg && msg.from && typeof msg.text === 'string') {
        const tgId = String(msg.from.id)
        const chatId = msg.chat.id
        const text = msg.text.trim()

        if (text === '/start' || text === '/help') {
          await tgSendMessage(env.BOT_TOKEN, chatId, [
            'Привет! Я бот ByteFace Academy.',
            '',
            '🎓 Нажмите кнопку ниже — академия откроется прямо здесь, без номера телефона:',
            'вход произойдёт автоматически по вашему аккаунту Telegram.',
            '',
            '💸 Учёт финансов прямо в чате:',
            '«500 еда» — расход 500 ₽ на еду',
            '«+20000 зарплата» — доход (плюс в начале)',
            'Записи появляются в разделе «Финансы» вашего кабинета.',
          ].join('\n'), {
            reply_markup: {
              keyboard: [[{ text: '🎓 Открыть академию', web_app: { url: 'https://bytefaceai.github.io/byteface-academy/?v=6' } }]],
              resize_keyboard: true,
            },
          })
          return json({ ok: true })
        }

        const parsed = parseMoneyMessage(text)
        if (parsed) {
          const tx = {
            id: crypto.randomUUID(),
            type: parsed.type,
            amount: parsed.amount,
            category: parsed.category,
            date: today(),
            note: 'из Telegram',
          }
          await env.BFA.put(`tx:${tgId}:${tx.id}`, JSON.stringify(tx))
          const sign = tx.type === 'income' ? '+' : '−'
          const word = tx.type === 'income' ? 'Доход' : 'Расход'
          await tgSendMessage(env.BOT_TOKEN, chatId, `✅ ${word}: ${sign}${fmtAmount(tx.amount)} ₽ · ${tx.category}\n\nОткрыть «Финансы»: https://bytefaceai.github.io/byteface-academy/finance`)
        } else {
          await tgSendMessage(env.BOT_TOKEN, chatId, 'Не понял. Напишите сумму и категорию, например:\n«500 еда» или «+20000 зарплата». Помощь: /help')
        }
      }
      return json({ ok: true })
    }

    if (url.pathname === '/' && request.method === 'GET') {
      return new Response(JSON.stringify({ ok: true, service: 'byteface-academy-api' }), { status: 200, headers: cors })
    }
    return new Response(JSON.stringify({ ok: false, error: 'not found' }), { status: 404, headers: cors })
}
