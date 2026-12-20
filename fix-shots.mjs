import { createServer } from 'http'
import { readFile } from 'fs/promises'
import { join, extname } from 'path'
import { fileURLToPath } from 'url'
import { chromium } from 'playwright-core'

const dist = fileURLToPath(new URL('./dist', import.meta.url))
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png' }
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
    res.writeHead(200, { 'content-type': 'text/html' })
    res.end(await readFile(join(dist, 'index.html')))
  }
})
await new Promise((r) => server.listen(8982, '127.0.0.1', r))
const base = 'http://127.0.0.1:8982/byteface-academy'
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })

// Мобильная страница входа
const mob = await browser.newPage()
await mob.setViewportSize({ width: 390, height: 844 })
await mob.goto(base + '/login', { waitUntil: 'load' })
await mob.evaluate(() => localStorage.clear())
await mob.goto(base + '/login', { waitUntil: 'commit' })
await mob.waitForTimeout(3500)
await mob.screenshot({ path: 'shots/fix-login-mobile.png' })
await mob.close()

// Десктоп кабинет (плотность меню)
const dt = await browser.newPage()
await dt.setViewportSize({ width: 1440, height: 900 })
await dt.goto(base + '/login', { waitUntil: 'commit' })
await dt.waitForTimeout(2500)
await dt.getByRole('button', { name: /Демо-вход без Telegram/ }).click()
await dt.waitForTimeout(600)
await dt.getByRole('button', { name: 'Ученик' }).first().click()
await dt.waitForTimeout(2000)
await dt.goto(base + '/finance', { waitUntil: 'commit' })
await dt.waitForTimeout(2500)
await dt.screenshot({ path: 'shots/fix-menu-desktop.png' })
await dt.close()
await browser.close()
server.close()
console.log('done')
