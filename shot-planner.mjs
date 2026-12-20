import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const today = new Date()
const tomorrow = new Date(); tomorrow.setDate(today.getDate() + 1)
const y2 = new Date(); y2.setDate(today.getDate() + 2)

const seed = async (page) => {
  await page.goto('https://bytefaceai.github.io/byteface-academy/login', { waitUntil: 'load' })
  await page.waitForTimeout(2500)
  await page.evaluate(([t, tm, y2]) => {
    localStorage.setItem('bfa-session-v1', 'u_student')
    const events = [
      { id: 'e1', title: 'Тренировка', date: t, start: '07:30', end: '09:00', color: '#22d3ee' },
      { id: 'e2', title: 'Созвон с командой', date: t, start: '12:00', end: '13:00', color: '#a78bfa' },
      { id: 'e3', title: 'Работа над проектом', date: t, start: '14:00', end: '17:00', color: '#f472b6' },
      { id: 'e4', title: 'Английский', date: t, start: null, end: null, color: '#34d399' },
      { id: 'e5', title: 'Встреча с ментором', date: tm, start: '11:00', end: '12:30', color: '#fbbf24' },
      { id: 'e6', title: 'Контент-план', date: y2, start: '16:00', end: null, color: '#60a5fa' },
      { id: 'e7', title: 'День рождения друга', date: y2, start: null, end: null, color: '#f87171' },
    ]
    localStorage.setItem('bfa-events-v1', JSON.stringify(events))
  }, [iso(today), iso(tomorrow), iso(y2)])
}

const page = await browser.newPage()
await page.setViewportSize({ width: 1440, height: 900 })
await seed(page)
await page.goto('https://bytefaceai.github.io/byteface-academy/planner', { waitUntil: 'load' })
await page.waitForTimeout(3000)
// вид недели
await page.click('button:has-text("Неделя")')
await page.waitForTimeout(600)
await page.screenshot({ path: 'shots/planner-v2-week.png' })
// месяц
await page.click('button:has-text("Месяц")')
await page.waitForTimeout(400)
await page.screenshot({ path: 'shots/planner-v2-month.png' })
await page.close()

const mob = await browser.newPage()
await mob.setViewportSize({ width: 390, height: 844 })
await seed(mob)
await mob.goto('https://bytefaceai.github.io/byteface-academy/planner', { waitUntil: 'load' })
await mob.waitForTimeout(3000)
await mob.click('button:has-text("Неделя")')
await mob.waitForTimeout(600)
await mob.screenshot({ path: 'shots/planner-v2-week-mobile.png' })
await mob.close()

await browser.close()
console.log('done')
