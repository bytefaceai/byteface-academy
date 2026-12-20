import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const page = await browser.newPage()
await page.setViewportSize({ width: 1440, height: 1000 })
await page.goto('https://bytefaceai.github.io/byteface-academy/login', { waitUntil: 'load' })
await page.waitForTimeout(2500)
await page.evaluate(() => {
  localStorage.setItem('bfa-session-v1', 'u_student')
  localStorage.setItem('bfa-events-v1', '[]')
})
await page.goto('https://bytefaceai.github.io/byteface-academy/planner', { waitUntil: 'load' })
await page.waitForTimeout(2500)

await page.getByRole('button', { name: /План на неделю/ }).click()
await page.waitForTimeout(500)
await page.getByRole('button', { name: /Рабочий график/ }).click()
await page.waitForTimeout(400)

// скриншот редактора с переключателем режимов
await page.screenshot({ path: 'shots/batch5-modes.png' })

// включить ночные
await page.getByRole('button', { name: 'Ночные', exact: true }).click()
await page.waitForTimeout(300)
await page.screenshot({ path: 'shots/batch5-night.png' })

await page.getByRole('button', { name: /Добавить в планер/ }).click()
await page.waitForTimeout(1800)
await page.screenshot({ path: 'shots/batch5-applied.png', fullPage: true })

await browser.close()
console.log('done')
