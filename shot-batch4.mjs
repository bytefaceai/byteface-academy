import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const page = await browser.newPage()
await page.setViewportSize({ width: 1440, height: 1000 })
await page.goto('https://bytefaceai.github.io/byteface-academy/login', { waitUntil: 'load' })
await page.waitForTimeout(2500)
await page.evaluate(() => {
  localStorage.setItem('bfa-session-v1', 'u_student')
  localStorage.setItem('bfa-finance-v1', JSON.stringify([
    { id: 't1', type: 'income', amount: 40000, category: 'Зарплата', date: '2026-12-20', note: '' },
    { id: 't2', type: 'expense', amount: 5000, category: 'Еда', date: '2026-12-20', note: '' },
  ]))
  localStorage.removeItem('bfa-fin-goal-v1')
})
await page.goto('https://bytefaceai.github.io/byteface-academy/finance', { waitUntil: 'load' })
await page.waitForTimeout(2500)

// 1. Заполнить форму цели и нажать «Поставить цель» → должно появиться предупреждение
await page.getByLabel('Название финансовой цели').fill('MacBook Pro')
await page.getByLabel('Сумма финансовой цели').fill('250000')
await page.getByRole('button', { name: /Поставить цель/ }).click()
await page.waitForTimeout(600)
await page.screenshot({ path: 'shots/batch4-confirm.png' })

// подтвердить
await page.getByRole('button', { name: /^Поставить цель$/ }).click()
await page.waitForTimeout(800)

// 2. Карточка цели со свечением + пополнение
await page.screenshot({ path: 'shots/batch4-goal.png' })
await page.getByRole('button', { name: /Пополнить/ }).click()
await page.waitForTimeout(500)
await page.getByRole('button', { name: /\+10 000 ₽/ }).click()
await page.getByRole('button', { name: /^Пополнить$/ }).click()
await page.waitForTimeout(800)
await page.screenshot({ path: 'shots/batch4-topped.png' })

await browser.close()
console.log('done')
