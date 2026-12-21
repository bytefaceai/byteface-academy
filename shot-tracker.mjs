import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })

const seed = async (page) => {
  await page.goto('https://bytefaceai.github.io/byteface-academy/login', { waitUntil: 'load' })
  await page.waitForTimeout(2500)
  await page.evaluate(() => {
    // вход под демо-учеником
    localStorage.setItem('bfa-session-v1', 'u_student')
    // демо-привычки
    const habits = [
      { id: 'habit_1', name: 'Тренировка', color: '#22d3ee', goalDays: 4, createdAt: new Date().toISOString() },
      { id: 'habit_2', name: 'Чтение 20 минут', color: '#a78bfa', goalDays: 6, createdAt: new Date().toISOString() },
      { id: 'habit_3', name: 'Без сахара', color: '#f472b6', goalDays: 7, createdAt: new Date().toISOString() },
    ]
    localStorage.setItem('bfa-habits-v1', JSON.stringify(habits))
    // лог за ~3 месяца с разной плотностью
    const log = {}
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const rnd = (seed) => { let x = seed; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280 } }
    const r1 = rnd(42), r2 = rnd(7), r3 = rnd(99)
    for (let i = 120; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i)
      const k = iso(d)
      if (i === 0 || r1() < 0.55) log[`habit_1|${k}`] = true
      if (i === 0 || r2() < 0.75) log[`habit_2|${k}`] = true
      if (i > 2 && r3() < 0.6) log[`habit_3|${k}`] = true
    }
    localStorage.setItem('bfa-habit-log-v1', JSON.stringify(log))
  })
}

const page = await browser.newPage()
await page.setViewportSize({ width: 1440, height: 900 })
await seed(page)
await page.goto('https://bytefaceai.github.io/byteface-academy/tracker', { waitUntil: 'load' })
await page.waitForTimeout(3000)
await page.screenshot({ path: 'shots/tracker-v2-desktop.png', fullPage: true })
// раскрыть карту года у первой привычки
await page.click('button[aria-label="Показать карту года"]')
await page.waitForTimeout(500)
await page.screenshot({ path: 'shots/tracker-v2-heatmap.png', fullPage: true })
await page.close()

const mob = await browser.newPage()
await mob.setViewportSize({ width: 390, height: 844 })
await seed(mob)
await mob.goto('https://bytefaceai.github.io/byteface-academy/tracker', { waitUntil: 'load' })
await mob.waitForTimeout(3000)
await mob.screenshot({ path: 'shots/tracker-v2-mobile.png', fullPage: true })
await mob.close()

await browser.close()
console.log('done')
