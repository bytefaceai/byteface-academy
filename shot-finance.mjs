import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const today = new Date()

const seed = async (page) => {
  await page.goto('https://bytefaceai.github.io/byteface-academy/login', { waitUntil: 'load' })
  await page.waitForTimeout(2500)
  await page.evaluate(() => {
    localStorage.setItem('bfa-session-v1', 'u_student')
    // синхронизацию не включаем — локальный режим, чтобы данные точно отобразились
    localStorage.removeItem('bfa-worker-sync-key')
    const mk = (offset) => { const d = new Date(); d.setDate(d.getDate() - offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
    const txs = []
    const rnd = (seed) => { let x = seed; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280 } }
    const r = rnd(11)
    const cats = ['Еда', 'Транспорт', 'Жильё', 'Развлечения', 'Одежда', 'Здоровье', 'Обучение']
    let i = 0
    for (let day = 14; day >= 0; day--) {
      const n = 1 + Math.floor(r() * 3)
      for (let k = 0; k < n; k++) {
        i++
        txs.push({
          id: `tx_${i}`,
          type: 'expense',
          amount: 150 + Math.round(r() * 2400),
          category: cats[Math.floor(r() * cats.length)],
          date: mk(day),
          note: r() < 0.4 ? ['Продукты', 'Метро', 'Кафе', 'Аптека', 'Курс'][Math.floor(r() * 5)] : '',
        })
      }
    }
    txs.push({ id: 'tx_inc1', type: 'income', amount: 85000, category: 'Зарплата', date: mk(10), note: '' })
    txs.push({ id: 'tx_inc2', type: 'income', amount: 12000, category: 'Подработка', date: mk(4), note: 'Проект' })
    localStorage.setItem('bfa-finance-v1', JSON.stringify(txs))
  })
}

const page = await browser.newPage()
await page.setViewportSize({ width: 1440, height: 900 })
await seed(page)
await page.goto('https://bytefaceai.github.io/byteface-academy/finance', { waitUntil: 'load' })
await page.waitForTimeout(3000)
await page.screenshot({ path: 'shots/finance-v2-desktop.png', fullPage: true })
await page.close()

const mob = await browser.newPage()
await mob.setViewportSize({ width: 390, height: 844 })
await seed(mob)
await mob.goto('https://bytefaceai.github.io/byteface-academy/finance', { waitUntil: 'load' })
await mob.waitForTimeout(3000)
await mob.screenshot({ path: 'shots/finance-v2-mobile.png', fullPage: true })
await mob.close()

await browser.close()
console.log('done')
