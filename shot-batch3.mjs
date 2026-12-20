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

// открыть диалог
await page.getByRole('button', { name: /План на неделю/ }).click()
await page.waitForTimeout(500)

// выбрать «Рабочий график» и отредактировать: убрать Пт, время 10:00–17:00
await page.getByRole('button', { name: /Рабочий график/ }).click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: 'Пт', exact: true }).click()
await page.waitForTimeout(200)
const timeInputs = page.locator('input[type="time"]')
await timeInputs.nth(0).fill('10:00')
await timeInputs.nth(1).fill('17:00')
await page.waitForTimeout(300)
await page.screenshot({ path: 'shots/batch3-dialog.png' })

// добавить спортзал как есть и применить
await page.getByRole('button', { name: /Спортзал/ }).click()
await page.getByRole('button', { name: /Добавить в планер/ }).click()
await page.waitForTimeout(1800)
await page.screenshot({ path: 'shots/batch3-applied.png', fullPage: true })

await browser.close()
console.log('done')
