import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const page = await browser.newPage()
await page.setViewportSize({ width: 1440, height: 900 })
await page.goto('https://bytefaceai.github.io/byteface-academy/login', { waitUntil: 'load' })
await page.waitForTimeout(2500)
await page.evaluate(() => {
  localStorage.setItem('bfa-session-v1', 'u_student')
  const mk = (offset) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  localStorage.setItem('bfa-goals-v1', JSON.stringify([
    { id: 'g1', title: 'Накопить на MacBook Pro', color: '#a78bfa', deadline: mk(45), target: 250000, unit: '₽', current: 162500 },
    { id: 'g2', title: 'Пробежать полумарафон', color: '#22d3ee', deadline: mk(9), target: 21, unit: 'км', current: 14 },
    { id: 'g3', title: 'Прочитать 12 книг', color: '#34d399', deadline: mk(11), target: 12, unit: 'шт', current: 12 },
    { id: 'g4', title: 'Снизить вес до 75 кг', color: '#fbbf24', deadline: mk(-5), target: 10, unit: 'кг', current: 6 },
    { id: 'g5', title: 'Запустить свой подкаст', color: '#f472b6', deadline: null, target: null, unit: '', current: 0 },
  ]))
})
await page.goto('https://bytefaceai.github.io/byteface-academy/goals', { waitUntil: 'load' })
await page.waitForTimeout(3000)
await page.screenshot({ path: 'shots/goals-v2-desktop.png', fullPage: true })
await page.close()
await browser.close()
console.log('done')
