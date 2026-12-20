import { createServer } from 'http'
import { readFile } from 'fs/promises'
import { join, extname } from 'path'
import { fileURLToPath } from 'url'
import { chromium } from 'playwright-core'

const dist = fileURLToPath(new URL('./dist', import.meta.url))
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0])
  if (!p.startsWith('/byteface-academy')) { res.writeHead(404); return res.end() }
  p = p.slice('/byteface-academy'.length) || '/'
  try {
    const file = p === '/' ? 'index.html' : p
    const body = await readFile(join(dist, file))
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' })
    res.end(body)
  } catch {
    try { res.writeHead(200, { 'content-type': 'text/html' }); res.end(await readFile(join(dist, 'index.html'))) }
    catch { res.writeHead(404); res.end() }
  }
})
await new Promise((r) => server.listen(8981, '127.0.0.1', r))
const base = 'http://127.0.0.1:8981/byteface-academy'
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })
const page = await browser.newPage()
await page.setViewportSize({ width: 1440, height: 900 })
page.setDefaultTimeout(15000)
await page.goto(base + '/login', { waitUntil: 'load' })
await page.evaluate(() => localStorage.clear())
await page.goto(base + '/login', { waitUntil: 'commit' })
await page.waitForTimeout(2500)
await page.getByRole('button', { name: /Демо-вход без Telegram/ }).click()
await page.waitForTimeout(600)
await page.getByRole('button', { name: 'Ученик' }).first().click()
await page.waitForTimeout(1800)
await page.goto(base + '/finance', { waitUntil: 'commit' })
await page.waitForTimeout(2500)
console.log('btn next count:', await page.getByRole('button', { name: 'Следующий месяц' }).count())
console.log('btn reset count:', await page.getByRole('button', { name: 'К текущему месяцу' }).count())
await page.getByRole('button', { name: 'Следующий месяц' }).click()
await page.waitForTimeout(800)
console.log('after click reset count:', await page.getByRole('button', { name: 'К текущему месяцу' }).count())
console.log('month header:', await page.locator('.capitalize').first().textContent())
await browser.close()
server.close()
