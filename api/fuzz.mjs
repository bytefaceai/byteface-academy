// Фуззинг голосового агента: 3 круга по N «голосовых», каждое — 7 задач.
// Генератор знает эталонный ответ и сверяет: суммы, типы, даты (факты ≤ сегодня), времена событий, названия.
import { parseVoiceNote } from './voice-test.mjs'

// --- seeded RNG ---
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const TODAY = new Date()
const localISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const baseISO = localISO(TODAY)
const DOW = TODAY.getDay()
const isoAdd = (d) => { const x = new Date(TODAY); x.setDate(x.getDate() + d); return localISO(x) }
const DOW_OFFS = { воскресенье: (0 - DOW + 7) % 7 || 7, понедельник: (1 - DOW + 7) % 7 || 7, вторник: (2 - DOW + 7) % 7 || 7, среда: (3 - DOW + 7) % 7 || 7, четверг: (4 - DOW + 7) % 7 || 7, пятница: (5 - DOW + 7) % 7 || 7, суббота: (6 - DOW + 7) % 7 || 7 }
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
const concreteDate = (off) => {
  const d = new Date(TODAY)
  d.setDate(d.getDate() + off)
  return { off, day: d.getDate(), month: d.getMonth(), monthName: MONTHS_GEN[d.getMonth()] }
}
const CONCRETE_A = concreteDate(20)
const CONCRETE_B = concreteDate(45)
const numericDate = (d) => `${String(d.day).padStart(2, '0')}.${String(d.month + 1).padStart(2, '0')}`

const pick = (rnd, arr) => arr[Math.floor(rnd() * arr.length)]

// ---------- банки данных ----------
const AMOUNTS = [
  { say: '500', val: 500 }, { say: '1200', val: 1200 }, { say: '1527', val: 1527 },
  { say: '34990', val: 34990 }, { say: '88', val: 88 }, { say: '7400', val: 7400 },
  { say: 'пятьсот', val: 500 }, { say: 'две тысячи', val: 2000 },
  { say: 'тысяча пятьсот тридцать восемь', val: 1538 }, { say: 'тысяча пятьсот двадцать семь', val: 1527 },
  { say: 'восемьдесят тысяч', val: 80000 }, { say: 'пятьдесят тысяч', val: 50000 },
  { say: 'триста тысяч', val: 300000 }, { say: 'двенадцать тысяч', val: 12000 },
  { say: 'сотку', val: 100 }, { say: 'полтинник', val: 50 },
  { say: '1,5к', val: 1500 }, { say: '15к', val: 15000 }, { say: '3 тысячи', val: 3000 },
  { say: '73 с половиной тысячи', val: 73500 }, { say: '2 с половиной тысячи', val: 2500 },
  { say: '14678', val: 14678 }, { say: '23231', val: 23231 },
  { say: '14 678', val: 14678 }, { say: '23 231', val: 23231 },
  { say: 'четырнадцать тысяч шестьсот семьдесят восемь', val: 14678 },
  { say: 'двадцать три тысячи двести тридцать один', val: 23231 },
]
const RUB = ['', ' рублей', ' рубля', '₽']

const EXP_FORMS = (amt, rub) => [
  { text: `потратил на такси ${amt}${rub}`, type: 'expense', amount: null, cat: 'такси' },
  { text: `потратил ${amt}${rub} на продукты`, type: 'expense', amount: null, cat: 'продукт' },
  { text: `отдал за квартиру ${amt}${rub}`, type: 'expense', amount: null, cat: 'квартир' },
  { text: `заплатил за интернет ${amt}${rub}`, type: 'expense', amount: null, cat: 'интернет' },
  { text: `купил лекарства на ${amt}${rub}`, type: 'expense', amount: null, cat: 'лекарств' },
  { text: `перевел другу ${amt}${rub}`, type: 'expense', amount: null, cat: 'другу' },
  { text: `заправил машину на ${amt}${rub}`, type: 'expense', amount: null, cat: 'машин' },
  { text: `потратил на одежду ${amt}${rub}`, type: 'expense', amount: null, cat: 'одежд' },
]
const INC_FORMS = (amt, rub) => [
  { text: `заработал ${amt}${rub}`, type: 'income', amount: null, cat: '' },
  { text: `получил зарплату ${amt}${rub}`, type: 'income', amount: null, cat: 'зарплат' },
  { text: `пришло ${amt}${rub} за заказ`, type: 'income', amount: null, cat: '' },
  { text: `заработал на фрилансе ${amt}${rub}`, type: 'income', amount: null, cat: 'фриланс' },
]

const HABITS = [
  { re: 'не курил', name: 'Бросаю никотин' },
  { re: 'без никотина', name: 'Бросаю никотин' },
  { re: 'не вейпил', name: 'Бросаю никотин' },
  { re: 'не пил', name: 'Год без алкоголя' },
  { re: 'без алкоголя', name: 'Год без алкоголя' },
  { re: 'трезвый день', name: 'Год без алкоголя' },
  { re: 'выпил два литра воды', name: '2 литра воды' },
  { re: 'выпил 2 литра воды', name: '2 литра воды' },
  { re: 'норма воды выполнена', name: '2 литра воды' },
  { re: 'принял витамины', name: 'Приём БАДов' },
  { re: 'принял бады', name: 'Приём БАДов' },
  { re: 'прочитал книгу', name: 'Чтение 20 минут' },
  { re: 'почитал', name: 'Чтение 20 минут' },
  { re: 'позанимался спортом', name: 'Спорт' },
  { re: 'сходил в зал', name: 'Спорт' },
  { re: 'пробежал', name: 'Спорт' },
  { re: 'потренировался', name: 'Спорт' },
]

const EVENTS = [
  { text: 'обед в 13:00', title: 'обед', start: '13:00', off: 0 },
  { text: 'завтра в 13:00 обед', title: 'обед', start: '13:00', off: 1 },
  { text: 'ужин в 19:30', title: 'ужин', start: '19:30', off: 0 },
  { text: 'завтрак в 7 утра', title: 'завтрак', start: '07:00', off: 0 },
  { text: 'завтра в 9:30 завтрак', title: 'завтрак', start: '09:30', off: 1 },
  { text: 'встреча с Мишей завтра в 12:30', title: 'встреч', start: '12:30', off: 1 },
  { text: 'запланируй встречу с Максимом завтра в 15:00', title: 'встреч', exactTitle: 'Встреча с Максимом', start: '15:00', off: 1 },
  { text: 'послезавтра в 19 тренировка', title: 'тренировк', start: '19:00', off: 2 },
  { text: 'завтра в семь вечера созвон с командой', title: 'созвон', start: '19:00', off: 1 },
  { text: 'поставь в график на послезавтра в 18 стоматолог', title: 'стоматолог', start: '18:00', off: 2 },
  { text: 'сегодня в 21 кино', title: 'кино', start: '21:00', off: 0 },
  { text: 'в пятницу в 15 врач', title: 'врач', start: '15:00', off: DOW_OFFS['пятница'] },
  { text: 'в понедельник в 10:00 собеседование', title: 'собеседовани', start: '10:00', off: DOW_OFFS['понедельник'] },
  { text: 'завтра в 8 утра бассейн', title: 'бассейн', start: '08:00', off: 1 },
  { text: 'в субботу в 11 шопинг с Аней', title: 'шопинг', start: '11:00', off: DOW_OFFS['суббота'] },
  { text: 'запланируй встречу с Денисом через 10 дней в 14:45', title: 'встреч', exactTitle: 'Встреча с Денисом', start: '14:45', off: 10 },
  { text: 'поставь созвон с командой через 3 дня в 11:15', title: 'созвон', start: '11:15', off: 3 },
  { text: 'добавь тренировку через неделю в 8 утра', title: 'тренировк', start: '08:00', off: 7 },
  { text: 'напомни про стоматолога через 2 недели в 17:40', title: 'стоматолог', start: '17:40', off: 14 },
  { text: `запланируй встречу с Олегом на ${CONCRETE_A.day} ${CONCRETE_A.monthName} в 16:20`, title: 'встреч', exactTitle: 'Встреча с Олегом', start: '16:20', off: CONCRETE_A.off },
  { text: `поставь в график на ${numericDate(CONCRETE_B)} в 18:30 встреча с Анной`, title: 'встреч', exactTitle: 'Встреча с Анной', start: '18:30', off: CONCRETE_B.off },
  { text: 'запланируй встречу с Леной через 10 дней', title: 'встреч', exactTitle: 'Встреча с Леной', start: null, off: 10 },
]

const FILLER = ['смотри, ', 'короче, ', 'дружище, ', 'итак, ', 'слушай, ', '']
const DATE_FACT = ['сегодня', 'вчера', 'сегодня', 'сегодня']

// ---------- генерация одного «голосового» ----------
function genVoice(rnd) {
  const tasks = []
  const used = new Set()
  const take = (bank, key) => {
    for (let tries = 0; tries < 40; tries++) {
      const it = pick(rnd, bank)
      if (!used.has(it[key])) { used.add(it[key]); return it }
    }
    return pick(rnd, bank)
  }
  // 3 траты + 1 доход + 1 привычка + 2 события = 7 задач
  for (let i = 0; i < 3; i++) {
    const amt = pick(rnd, AMOUNTS); const rub = pick(rnd, RUB)
    const f = take(EXP_FORMS(amt.say, rub), 'cat')
    const d = pick(rnd, DATE_FACT)
    tasks.push({ text: `${d} ${f.text}`, kind: 'tx', type: f.type, amount: amt.val, cat: f.cat, off: d === 'вчера' ? -1 : 0 })
  }
  {
    const amt = pick(rnd, AMOUNTS); const rub = pick(rnd, RUB)
    const f = take(INC_FORMS(amt.say, rub), 'cat')
    const d = pick(rnd, DATE_FACT)
    tasks.push({ text: `${d} ${f.text}`, kind: 'tx', type: f.type, amount: amt.val, cat: f.cat, off: d === 'вчера' ? -1 : 0 })
  }
  {
    const h = take(HABITS, 're')
    const d = pick(rnd, DATE_FACT)
    tasks.push({ text: `${d} ${h.re}`, kind: 'habit', name: h.name, off: d === 'вчера' ? -1 : 0 })
  }
  for (let i = 0; i < 2; i++) {
    const e = take(EVENTS, 'text')
    tasks.push({ text: e.text, kind: 'event', title: e.title, start: e.start, off: e.off })
  }
  // перемешиваем и склеиваем: обычно запятые, иногда без (слипшийся текст), иногда «а потом»
  for (let i = tasks.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1));[tasks[i], tasks[j]] = [tasks[j], tasks[i]] }
  let phrase = pick(rnd, FILLER)
  tasks.forEach((t, i) => {
    if (i === 0) phrase += t.text
    else {
      const r = rnd()
      phrase += r < 0.72 ? ', ' + t.text : r < 0.88 ? ' а потом ' + t.text : ' ' + t.text // 12% — слипшийся без запятой
    }
  })
  return { phrase, tasks }
}

// ---------- сверка с эталоном ----------
function check(voice) {
  const r = parseVoiceNote(voice.phrase, baseISO)
  const errs = []
  const expTx = voice.tasks.filter((t) => t.kind === 'tx')
  const expEv = voice.tasks.filter((t) => t.kind === 'event')
  const expHb = voice.tasks.filter((t) => t.kind === 'habit')
  const total = r.transactions.length + r.events.length + r.habits.length + r.goals.length

  if (total > 7) errs.push(`лимит: получили ${total} задач вместо максимум 7`)
  if (r.transactions.length !== expTx.length) errs.push(`tx: ждали ${expTx.length}, получили ${r.transactions.length}`)
  if (r.events.length !== expEv.length) errs.push(`events: ждали ${expEv.length}, получили ${r.events.length}`)
  if (r.habits.length !== expHb.length) errs.push(`habits: ждали ${expHb.length}, получили ${r.habits.length}`)

  // суммы (мультисет)
  const expAmts = expTx.map((t) => t.amount).sort((a, b) => a - b)
  const gotAmts = r.transactions.map((t) => t.amount).sort((a, b) => a - b)
  if (JSON.stringify(expAmts) !== JSON.stringify(gotAmts)) errs.push(`суммы: ждали [${expAmts}], получили [${gotAmts}]`)
  // типы доход/расход
  const expInc = expTx.filter((t) => t.type === 'income').length
  const gotInc = r.transactions.filter((t) => t.type === 'income').length
  if (expInc !== gotInc) errs.push(`income: ждали ${expInc}, получили ${gotInc}`)
  // факты не в будущем
  for (const t of r.transactions) if (t.date > baseISO) errs.push(`tx в будущем: ${t.amount} на ${t.date}`)
  for (const h of r.habits) if (h.date > baseISO) errs.push(`habit в будущем: ${h.name} на ${h.date}`)
  // ожидаемые даты фактов
  for (const t of expTx) {
    const want = isoAdd(t.off)
    if (!r.transactions.some((x) => x.amount === t.amount && x.date === want)) errs.push(`нет tx ${t.amount} на ${want}`)
  }
  // категории
  for (const t of expTx) {
    if (!t.cat) continue
    const hit = r.transactions.some((x) => x.amount === t.amount && x.category.toLowerCase().includes(t.cat))
    if (!hit) errs.push(`категория для ${t.amount}: ждали «${t.cat}», есть ${r.transactions.map((x) => x.amount + '=' + x.category).join(', ')}`)
  }
  // события: время, дата, название
  for (const e of expEv) {
    const want = isoAdd(e.off)
    const hit = r.events.some((x) => x.start === e.start && x.date === want && (e.exactTitle ? x.title === e.exactTitle : x.title.toLowerCase().includes(e.title)))
    if (!hit) errs.push(`событие «${e.title}» ${e.start} ${want}: есть ${r.events.map((x) => `${x.title}@${x.start}(${x.date})`).join(', ') || '—'}`)
  }
  // привычки
  for (const h of expHb) {
    const want = isoAdd(h.off)
    if (!r.habits.some((x) => x.name === h.name && x.date === want)) errs.push(`привычка ${h.name} на ${want}: есть ${r.habits.map((x) => x.name + '(' + x.date + ')').join(', ') || '—'}`)
  }
  return errs
}

// ---------- запуск ----------
const N = Number(process.argv[2] || 150)
let totalFail = 0
for (let round = 1; round <= 3; round++) {
  const rnd = mulberry32(round * 1000 + 7)
  let fails = 0
  const examples = []
  for (let i = 0; i < N; i++) {
    const v = genVoice(rnd)
    const errs = check(v)
    if (errs.length) {
      fails++
      if (examples.length < 12) examples.push({ phrase: v.phrase, errs })
    }
  }
  console.log(`\n=== КРУГ ${round}: ${N - fails}/${N} ок, провалов ${fails} ===`)
  for (const e of examples) {
    console.log('\nФРАЗА:', e.phrase)
    for (const err of e.errs) console.log('  ✗', err)
  }
  totalFail += fails
}
console.log(`\n>>> ИТОГО провалов: ${totalFail}`)
if (totalFail) process.exitCode = 1
