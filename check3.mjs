import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
await page.goto('http://localhost:7100/login', { waitUntil: 'networkidle' })
await page.getByRole('button', { name: /Войти через Telegram/ }).click()
await page.getByRole('button', { name: /Демо Ученик/ }).click()
await page.waitForURL('**/directions')
await page.waitForTimeout(900)
const rowCount = await page.evaluate(() => {
  const cards = [...document.querySelectorAll('main a[href^="/directions/dir"]')]
  const tops = cards.map(c => Math.round(c.getBoundingClientRect().top))
  const first = tops[0]
  return cards.filter((_, i) => Math.abs(tops[i] - first) < 5).length
})
console.log('CARDS IN FIRST ROW:', rowCount)
await page.screenshot({ path: 'check3.png' })
await browser.close()
