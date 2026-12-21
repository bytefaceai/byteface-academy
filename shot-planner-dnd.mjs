import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const today = new Date()

const seed = async (page) => {
  await page.goto('https://bytefaceai.github.io/byteface-academy/login', { waitUntil: 'load' })
  await page.waitForTimeout(2500)
  await page.evaluate(() => {
    localStorage.setItem('bfa-session-v1', 'u_student')
    const mk = (offset) => { const d = new Date(); d.setDate(d.getDate() - offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
    const t = mk(0)
    const events = [
      { id: 'e1', title: 'Тренировка', date: t, start: '07:30', end: '09:00', color: '#22d3ee' },
      { id: 'e2', title: 'Созвон с командой', date: t, start: '12:00', end: '13:00', color: '#a78bfa' },
      { id: 'e3', title: 'Работа над проектом', date: t, start: '14:00', end: '17:00', color: '#f472b6' },
      { id: 'e4', title: 'Английский', date: t, start: null, end: null, color: '#34d399' },
      { id: 'e5', title: 'Встреча с ментором', date: mk(1), start: '11:00', end: '12:30', color: '#fbbf24' },
    ]
    localStorage.setItem('bfa-events-v1', JSON.stringify(events))
  })
}

const page = await browser.newPage()
await page.setViewportSize({ width: 1440, height: 900 })
await seed(page)
await page.goto('https://bytefaceai.github.io/byteface-academy/planner', { waitUntil: 'load' })
await page.waitForTimeout(3000)
await page.click('button:has-text("Неделя")')
await page.waitForTimeout(800)

// --- Тест 1: перетаскивание блока вниз на ~1 час ---
const block = page.locator('[title*="Созвон с командой"]').first()
const box = await block.boundingBox()
const cx = box.x + box.width / 2
const cy = box.y + box.height / 2
await page.mouse.move(cx, cy)
await page.mouse.down()
await page.mouse.move(cx, cy + 104, { steps: 12 }) // 104px = 2 часа
await page.mouse.up()
await page.waitForTimeout(800)
const after = await page.evaluate(() => JSON.parse(localStorage.getItem('bfa-events-v1')).find((e) => e.id === 'e2'))
console.log('после перетаскивания:', after.start, '—', after.end)
console.log(after.start === '14:00' ? 'DRAG-MOVE OK' : 'DRAG-MOVE FAIL')

// --- Тест 2: растягивание нижнего края на ~1 час ---
const block3 = page.locator('[title*="Работа над проектом"]').first()
const b3 = await block3.boundingBox()
const hx = b3.x + b3.width / 2
const hy = b3.y + b3.height - 3
await page.mouse.move(hx, hy)
await page.mouse.down()
await page.mouse.move(hx, hy + 52, { steps: 10 })
await page.mouse.up()
await page.waitForTimeout(800)
const after3 = await page.evaluate(() => JSON.parse(localStorage.getItem('bfa-events-v1')).find((e) => e.id === 'e3'))
console.log('после растягивания:', after3.start, '—', after3.end)
console.log(after3.end === '18:00' ? 'DRAG-RESIZE OK' : 'DRAG-RESIZE FAIL')

await page.screenshot({ path: 'shots/planner-v22-week.png' })
await page.close()

await browser.close()
console.log('done')
