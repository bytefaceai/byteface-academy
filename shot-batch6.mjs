import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const page = await browser.newPage()
await page.setViewportSize({ width: 1440, height: 1000 })
await page.goto('https://bytefaceai.github.io/byteface-academy/login', { waitUntil: 'load' })
await page.waitForTimeout(2500)
await page.evaluate(() => {
  localStorage.setItem('bfa-session-v1', 'u_admin')
})
await page.goto('https://bytefaceai.github.io/byteface-academy/admin/users', { waitUntil: 'load' })
await page.waitForTimeout(3500)
await page.screenshot({ path: 'shots/batch6-users.png', fullPage: true })

// сортировка по имени
await page.getByRole('button', { name: /Имя/ }).click()
await page.waitForTimeout(600)
await page.screenshot({ path: 'shots/batch6-byname.png', fullPage: true })

// сортировка по подписке
await page.getByRole('button', { name: /Подписка/ }).click()
await page.waitForTimeout(600)
await page.screenshot({ path: 'shots/batch6-bysub.png', fullPage: true })

await browser.close()
console.log('done')
