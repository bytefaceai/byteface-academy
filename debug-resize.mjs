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
    { id: 'e3', title: 'Работа над проектом', date: mk(0), start: '14:00', end: '17:00', color: '#f472b6' },
  ]))
})
await page.goto('https://bytefaceai.github.io/byteface-academy/planner', { waitUntil: 'load' })
await page.waitForTimeout(3000)
await page.click('button:has-text("Неделя")')
await page.waitForTimeout(800)

// логируем pointer-события на странице
await page.evaluate(() => {
  window.__log = []
  window.addEventListener('pointerdown', (e) => window.__log.push(`down ${e.clientX},${e.clientY} target=${e.target.className?.toString().slice(0, 40)}`), true)
  window.addEventListener('pointerup', (e) => window.__log.push(`up ${e.clientX},${e.clientY}`), true)
})

const block3 = page.locator('[title*="Работа над проектом"]').first()
const b3 = await block3.boundingBox()
console.log('box:', JSON.stringify(b3))
const hx = b3.x + b3.width / 2
const hy = b3.y + b3.height - 3
const el = await page.evaluate(([x, y]) => {
  const el = document.elementFromPoint(x, y)
  return el ? el.className.toString().slice(0, 60) : 'null'
}, [hx, hy])
console.log('element at handle point:', el)
await page.mouse.move(hx, hy)
await page.mouse.down()
await page.mouse.move(hx, hy + 52, { steps: 10 })
await page.mouse.up()
await page.waitForTimeout(500)
const after3 = await page.evaluate(() => JSON.parse(localStorage.getItem('bfa-events-v1')).find((e) => e.id === 'e3'))
console.log('after:', after3.start, '—', after3.end)
console.log(await page.evaluate(() => window.__log.join('\n')))
await browser.close()
