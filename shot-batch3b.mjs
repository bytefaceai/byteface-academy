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

const dialog = page.locator('[role="dialog"]')
const timeInputs = dialog.locator('input[type="time"]')
await timeInputs.nth(0).click()
await timeInputs.nth(0).pressSequentially('1000')
await timeInputs.nth(1).click()
await timeInputs.nth(1).pressSequentially('1700')
await page.waitForTimeout(300)
await page.screenshot({ path: 'shots/batch3-dialog2.png' })

await page.getByRole('button', { name: /Добавить в планер/ }).click()
await page.waitForTimeout(1800)
await page.screenshot({ path: 'shots/batch3-applied2.png', fullPage: true })

await browser.close()
console.log('done')
