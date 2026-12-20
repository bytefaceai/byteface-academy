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
await page.screenshot({ path: 'shots/batch7-buttons.png' })

// диалог: выбрать рабочий график + спортзал, применить на месяц
await page.getByRole('button', { name: /План на месяц/ }).click()
await page.waitForTimeout(500)
await page.getByRole('button', { name: /Рабочий график/ }).click()
await page.getByRole('button', { name: /Спортзал/ }).click()
await page.waitForTimeout(300)
await page.screenshot({ path: 'shots/batch7-dialog.png' })
await page.getByRole('button', { name: /^На месяц$/ }).click()
await page.waitForTimeout(2000)
await page.screenshot({ path: 'shots/batch7-month.png', fullPage: true })

await browser.close()
console.log('done')
