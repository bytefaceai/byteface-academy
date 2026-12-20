import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const page = await browser.newPage()
await page.setViewportSize({ width: 1440, height: 900 })
await page.goto('https://bytefaceai.github.io/byteface-academy/login', { waitUntil: 'load' })
await page.waitForTimeout(2500)
await page.evaluate(() => {
  localStorage.setItem('bfa-session-v1', 'u_student')
  const mk = (offset) => { const d = new Date(); d.setDate(d.getDate() - offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  localStorage.setItem('bfa-events-v1', JSON.stringify([
    { id: 'e2', title: 'Созвон с командой', date: mk(0), start: '12:00', end: '13:00', color: '#a78bfa' },
    { id: 'e3', title: 'Работа над проектом', date: mk(0), start: '14:00', end: '17:00', color: '#f472b6' },
  ]))
})
await page.goto('https://bytefaceai.github.io/byteface-academy/planner', { waitUntil: 'load' })
await page.waitForTimeout(3000)
await page.click('button:has-text("Неделя")')
await page.waitForTimeout(800)

// первое перетаскивание: e2 на 2 часа вниз
const block = page.locator('[title*="Созвон с командой"]').first()
const box = await block.boundingBox()
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
await page.mouse.down()
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 104, { steps: 12 })
await page.mouse.up()
await page.waitForTimeout(1000)

const block3 = page.locator('[title*="Работа над проектом"]').first()
const b3 = await block3.boundingBox()
console.log('e3 box after overlap:', JSON.stringify(b3))
const hx = b3.x + b3.width / 2
const hy = b3.y + b3.height - 3
const el = await page.evaluate(([x, y]) => {
  const el = document.elementFromPoint(x, y)
  return el ? `${el.tagName}.${el.className.toString().slice(0, 70)}` : 'null'
}, [hx, hy])
console.log('element at point:', el)
await browser.close()
