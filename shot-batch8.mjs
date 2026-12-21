import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const page = await browser.newPage()
await page.setViewportSize({ width: 1440, height: 1100 })
await page.goto('https://bytefaceai.github.io/byteface-academy/login', { waitUntil: 'load' })
await page.waitForTimeout(2500)
await page.evaluate(() => {
  localStorage.setItem('bfa-session-v1', 'u_student')
  localStorage.setItem('bfa-events-v1', '[]')
})
await page.goto('https://bytefaceai.github.io/byteface-academy/planner', { waitUntil: 'load' })
await page.waitForTimeout(2500)

// месячный режим
await page.getByRole('button', { name: /План на месяц/ }).click()
await page.waitForTimeout(500)
await page.getByRole('button', { name: /Спортзал/ }).click()
await page.waitForTimeout(400)
await page.screenshot({ path: 'shots/batch8-monthsel.png' })

// убрать все, выбрать только 5, 15 и 25 числа
await page.getByRole('button', { name: 'Очистить', exact: true }).click()
await page.waitForTimeout(200)
for (const d of ['5', '15', '25']) {
  await page.getByRole('button', { name: d, exact: true }).click()
  await page.waitForTimeout(150)
}
await page.screenshot({ path: 'shots/batch8-picked.png' })
await page.getByRole('button', { name: /Добавить в планер/ }).click()
await page.waitForTimeout(2000)
await page.screenshot({ path: 'shots/batch8-applied.png', fullPage: true })

await browser.close()
console.log('done')
