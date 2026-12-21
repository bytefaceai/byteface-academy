import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const page = await browser.newPage()
await page.setViewportSize({ width: 1440, height: 900 })
await page.goto('https://bytefaceai.github.io/byteface-academy/login', { waitUntil: 'load' })
await page.waitForTimeout(2500)
await page.evaluate(() => {
  localStorage.setItem('bfa-session-v1', 'u_student')
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const today = new Date()
  // привычки + отметки за 6 дней подряд
  localStorage.setItem('bfa-habits-v1', JSON.stringify([
    { id: 'h1', name: 'Тренировка', color: '#22d3ee', goalDays: 4 },
    { id: 'h2', name: 'Чтение 20 минут', color: '#a78bfa', goalDays: 6 },
  ]))
  const log = {}
  for (let i = 6; i >= 1; i--) {
    const d = new Date(); d.setDate(d.getDate() - i)
    log[`h1|${iso(d)}`] = true
    log[`h2|${iso(d)}`] = true
  }
  localStorage.setItem('bfa-habit-log-v1', JSON.stringify(log))
  // события сегодня
  localStorage.setItem('bfa-events-v1', JSON.stringify([
    { id: 'e1', title: 'Созвон с командой', date: iso(today), start: '14:00', end: '15:00', color: '#a78bfa' },
    { id: 'e2', title: 'Тренировка', date: iso(today), start: '19:00', end: null, color: '#22d3ee' },
  ]))
  // цели
  localStorage.setItem('bfa-goals-v1', JSON.stringify([
    { id: 'g1', title: 'Накопить на MacBook', color: '#a78bfa', deadline: (() => { const d = new Date(); d.setDate(d.getDate() + 30); return iso(d) })(), target: 250000, unit: '₽', current: 120000 },
    { id: 'g2', title: 'Пробежать полумарафон', color: '#22d3ee', deadline: (() => { const d = new Date(); d.setDate(d.getDate() + 9); return iso(d) })(), target: 21, unit: 'км', current: 14 },
  ]))
  // уроки пройдены
  const state = JSON.parse(localStorage.getItem('bfa-state-v2'))
  const prog = state.progress['u_student']
  const ids = Object.keys(prog.lessons).slice(0, 3)
  const isoFull = (d) => d.toISOString()
  ids.forEach((id, i) => { prog.lessons[id] = { status: 'completed', completedAt: (() => { const d = new Date(); d.setDate(d.getDate() - i - 1); return isoFull(d) })() } })
  let v = 0
  for (const k of Object.keys(prog.videos)) { if (v++ < 5) prog.videos[k] = { ...prog.videos[k], passed: true } }
  localStorage.setItem('bfa-state-v2', JSON.stringify(state))
  // лимит бюджета
  const txs = [{ id: 't1', type: 'expense', amount: 4200, category: 'Еда', date: iso(today), note: '' }]
  localStorage.setItem('bfa-finance-v1', JSON.stringify(txs))
  localStorage.setItem('bfa-budgets-v1', JSON.stringify({ 'Еда': 15000 }))
})
await page.goto('https://bytefaceai.github.io/byteface-academy/', { waitUntil: 'load' })
await page.waitForTimeout(3500)
await page.screenshot({ path: 'shots/home-v1.png', fullPage: true })
await page.close()
await browser.close()
console.log('done')
