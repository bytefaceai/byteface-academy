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
  localStorage.setItem('bfa-habits-v1', JSON.stringify([
    { id: 'h1', name: 'Тренировка', color: '#22d3ee', goalDays: 4, createdAt: new Date().toISOString() },
  ]))
  localStorage.setItem('bfa-events-v1', JSON.stringify([
    { id: 'e1', title: 'Созвон с командой', date: iso(today), start: '14:00', end: '15:00', color: '#a78bfa' },
  ]))
  localStorage.setItem('bfa-goals-v1', JSON.stringify([
    { id: 'g1', title: 'Накопить на MacBook', color: '#a78bfa', deadline: '2026-12-31', target: 250000, unit: '₽', current: 120000 },
  ]))
  localStorage.setItem('bfa-finance-v1', JSON.stringify([
    { id: 't1', type: 'income', amount: 300000, category: 'Зарплата', date: iso(today), note: '' },
    { id: 't2', type: 'expense', amount: 4200, category: 'Еда', date: iso(today), note: '' },
  ]))
  localStorage.setItem('bfa-budgets-v1', JSON.stringify({ 'Еда': 15000 }))
  localStorage.setItem('bfa-fin-goal-v1', JSON.stringify({ title: 'Подушка безопасности', target: 100000 }))
})

// 1. Главная
await page.goto('https://bytefaceai.github.io/byteface-academy/', { waitUntil: 'load' })
await page.waitForTimeout(3500)
await page.screenshot({ path: 'shots/batch2-home.png', fullPage: true })
console.log('home ok')

// 2. Трекер
await page.goto('https://bytefaceai.github.io/byteface-academy/tracker', { waitUntil: 'load' })
await page.waitForTimeout(2500)
await page.screenshot({ path: 'shots/batch2-tracker.png', fullPage: true })
console.log('tracker ok')

// 3. Планер + открыть диалог «План на неделю»
await page.goto('https://bytefaceai.github.io/byteface-academy/planner', { waitUntil: 'load' })
await page.waitForTimeout(2500)
await page.screenshot({ path: 'shots/batch2-planner.png', fullPage: true })
await page.getByRole('button', { name: /План на неделю/ }).click()
await page.waitForTimeout(600)
await page.screenshot({ path: 'shots/batch2-planner-plan.png', fullPage: true })
// выбрать шаблоны и применить
await page.getByRole('button', { name: /Спортзал/ }).click()
await page.getByRole('button', { name: /Поход в магазин/ }).click()
await page.getByRole('button', { name: /Добавить в планер/ }).click()
await page.waitForTimeout(1500)
await page.screenshot({ path: 'shots/batch2-planner-applied.png', fullPage: true })
console.log('planner ok')

// 4. Цели
await page.goto('https://bytefaceai.github.io/byteface-academy/goals', { waitUntil: 'load' })
await page.waitForTimeout(2500)
await page.getByRole('button', { name: /Прочитать 12 книг/ }).click()
await page.waitForTimeout(800)
await page.screenshot({ path: 'shots/batch2-goals.png', fullPage: true })
console.log('goals ok')

// 5. Финансы
await page.goto('https://bytefaceai.github.io/byteface-academy/finance', { waitUntil: 'load' })
await page.waitForTimeout(2500)
await page.screenshot({ path: 'shots/batch2-finance.png', fullPage: true })
console.log('finance ok')

await browser.close()
console.log('done')
