// Детерминированные регрессионные проверки голосового агента.
// Перед запуском извлекает актуальный разборщик из worker.js в генерируемый voice-test.mjs.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const apiDir = dirname(fileURLToPath(import.meta.url))
const worker = readFileSync(join(apiDir, 'worker.js'), 'utf8')
const start = worker.indexOf('/* ---------- Голосовой агент')
const end = worker.indexOf('/* ---------- Tribute: платежи', start)
if (start < 0 || end < 0) throw new Error('Не найден блок голосового агента в worker.js')

const testModule = join(apiDir, 'voice-test.mjs')
writeFileSync(testModule, worker.slice(start, end) + '\nexport { parseVoiceNote, findAmount, compoundAmount }\n')
const { parseVoiceNote } = await import(`${pathToFileURL(testModule).href}?run=${Date.now()}`)

const BASE = '2026-12-21'
const tests = []
const test = (name, fn) => tests.push({ name, fn })

test('14678 и 23231: цифры, разделитель тысяч и даты операций', () => {
  const r = parseVoiceNote(
    'сегодня потратил 14678 на продукты, вчера получил зарплату 23231, сегодня потратил 14 678 на такси, вчера заплатил за интернет 23 231',
    BASE,
  )
  assert.deepEqual(r.transactions.map((x) => x.amount), [14678, 23231, 14678, 23231])
  assert.deepEqual(r.transactions.map((x) => x.date), [BASE, '2026-12-20', BASE, '2026-12-20'])
})

test('Составные числительные 14678 и 23231', () => {
  const r = parseVoiceNote(
    'потратил четырнадцать тысяч шестьсот семьдесят восемь на продукты, перевел другу двадцать три тысячи двести тридцать один',
    BASE,
  )
  assert.deepEqual(r.transactions.map((x) => x.amount), [14678, 23231])
  assert.equal(r.transactions[1].category, 'Другу')
})

test('Завтра, послезавтра, через 10 дней и конкретные даты', () => {
  const r = parseVoiceNote(
    'запланируй встречу завтра в 15:00, поставь созвон послезавтра в 11:30, добавь встречу через 10 дней в 14:45, поставь встречу на 10 января в 16:20, поставь встречу на 04.02 в 18:30',
    BASE,
  )
  assert.deepEqual(r.events.map((x) => x.date), ['2026-12-22', '2026-12-23', '2026-12-31', '2027-01-10', '2027-02-04'])
  assert.deepEqual(r.events.map((x) => x.start), ['15:00', '11:30', '14:45', '16:20', '18:30'])
})

test('Через неделю и через 2 недели', () => {
  const r = parseVoiceNote('добавь тренировку через неделю в 8 утра, напомни про стоматолога через 2 недели в 17:40', BASE)
  assert.deepEqual(r.events.map((x) => x.date), ['2026-12-28', '2027-01-04'])
  assert.deepEqual(r.events.map((x) => x.start), ['08:00', '17:40'])
})

test('Числовая дата не разрывается точкой и не попадает в название', () => {
  const r = parseVoiceNote('поставь в график на 04.02 в 18:30 встреча с Анной', BASE)
  assert.equal(r.events.length, 1)
  assert.equal(r.events[0].date, '2027-02-04')
  assert.equal(r.events[0].title, 'Встреча с Анной')
})

test('Склеенные доход и встреча сохраняют свои сумму, дату и название', () => {
  const r = parseVoiceNote('сегодня заработал 7400 рубля запланируй встречу с Денисом через 10 дней в 14:45, сегодня не курил', BASE)
  assert.equal(r.transactions.length, 1)
  assert.equal(r.transactions[0].amount, 7400)
  assert.equal(r.transactions[0].type, 'income')
  assert.equal(r.events.length, 1)
  assert.equal(r.events[0].date, '2026-12-31')
  assert.equal(r.events[0].title, 'Встреча с Денисом')
  assert.equal(r.habits[0].date, BASE)
})

test('День недели принадлежит второму событию в склеенной фразе', () => {
  const r = parseVoiceNote('запланируй встречу с Леной через 10 дней в субботу в 11 шопинг с Аней', BASE)
  assert.equal(r.events.length, 2)
  assert.equal(r.events[0].date, '2026-12-31')
  assert.equal(r.events[1].date, '2026-12-26')
  assert.equal(r.events[1].start, '11:00')
  assert.equal(r.events[1].title, 'Шопинг с Аней')
})

test('Даты привычки и расхода не смешиваются без запятой', () => {
  const r = parseVoiceNote('сегодня не пил вчера потратил 23231 рубля на продукты', BASE)
  assert.equal(r.habits[0].date, BASE)
  assert.equal(r.transactions[0].date, '2026-12-20')
  assert.equal(r.transactions[0].amount, 23231)
})

test('Из 9 задач возвращаются только первые 7', () => {
  const phrase = Array.from({ length: 9 }, (_, i) => `потратил ${(i + 1) * 100} на продукты`).join(', ')
  const r = parseVoiceNote(phrase, BASE)
  const total = r.transactions.length + r.events.length + r.habits.length + r.goals.length
  assert.equal(total, 7)
  assert.deepEqual(r.transactions.map((x) => x.amount), [100, 200, 300, 400, 500, 600, 700])
})

let failed = 0
for (const { name, fn } of tests) {
  try {
    fn()
    console.log(`✓ ${name}`)
  } catch (error) {
    failed++
    console.error(`✗ ${name}`)
    console.error(error)
  }
}

console.log(`\nРегрессия: ${tests.length - failed}/${tests.length} проверок пройдено`)
if (failed) process.exitCode = 1
