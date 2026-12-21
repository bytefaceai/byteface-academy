import { chromium } from 'playwright-core'

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:7173'

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })

// Мок ответа /api/ai — показываем превью без реального ключа
await page.route('**/api/ai', (route) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      ok: true,
      transactions: [
        { type: 'income', amount: 30000, category: 'Зарплата', date: '2026-12-20', note: '' },
        { type: 'expense', amount: 520, category: 'Продукты', date: '2026-12-20', note: 'магнит' },
      ],
      events: [{ title: 'Тренировка', date: '2026-12-21', start: '19:00', end: '20:30' }],
      habits: [{ name: 'Спорт', date: '2026-12-20' }],
      goals: [],
    }),
  })
)
await page.route('**/api/key', (route) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, key: 'testkey123' }) })
)
await page.route('**/api/entitlement', (route) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, entitlement: null, payments: [] }) })
)

await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' })
await page.evaluate(() => {
  localStorage.setItem('bfa-session-v1', 'u_student')
  localStorage.setItem('bfa-worker-sync-v1', 'testkey123')
  localStorage.setItem('bfa-habits-v1', JSON.stringify([{ id: 'h1', name: 'Спорт', color: '#34d399', goalDays: 7, createdAt: '2026-12-01' }]))
  localStorage.setItem('bfa-goals-v1', JSON.stringify([{ id: 'g1', title: 'Подушка безопасности', color: '#22d3ee', deadline: '2026-12-31', target: 100000, unit: '₽', current: 5000 }]))
})
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.waitForTimeout(800)

// Кнопка-микрофон
await page.screenshot({ path: 'shot-ai-button.png' })

// Открыть панель
await page.click('button[aria-label="Голосовой агент"]')
await page.waitForTimeout(400)
await page.screenshot({ path: 'shot-ai-panel.png' })

// Отправить текст → превью
await page.fill('input[placeholder*="Например"]', 'заработал 30к, потратил 520 на продукты, завтра в 19:00 тренировка, сегодня позанимался спортом')
await page.click('button:has-text("Отправить")')
await page.waitForTimeout(600)
await page.screenshot({ path: 'shot-ai-preview.png', fullPage: false })

// Применить
await page.click('button:has-text("Применить")')
await page.waitForTimeout(800)
await page.screenshot({ path: 'shot-ai-done.png' })

// Проверка, что данные применились
const check = await page.evaluate(() => ({
  events: JSON.parse(localStorage.getItem('bfa-events-v1') || '[]'),
  habitLog: JSON.parse(localStorage.getItem('bfa-habit-log-v1') || '{}'),
}))
console.log('events:', JSON.stringify(check.events))
console.log('habitLog:', JSON.stringify(check.habitLog))

await browser.close()
console.log('OK')
