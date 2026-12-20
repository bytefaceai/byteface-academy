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
await new Promise((r) => server.listen(8984, '127.0.0.1', r))
const base = 'http://127.0.0.1:8984/byteface-academy'
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })
const page = await browser.newPage()
await page.setViewportSize({ width: 390, height: 844 })
page.setDefaultTimeout(15000)
await page.addInitScript(() => {
  localStorage.clear()
  const inject = () => {
    const w = window
    try {
      if (w.Telegram?.WebApp) {
        w.Telegram.WebApp.initDataUnsafe = { user: { id: 999001, first_name: 'Мини', username: 'mini_app_user' } }
        w.__injected = true
      } else {
        setTimeout(inject, 50)
      }
    } catch (e) {
      w.__injectError = String(e)
    }
  }
  inject()
})
await page.goto(base + '/login', { waitUntil: 'load' })
await page.waitForTimeout(4000)
const state = await page.evaluate(() => {
  const w = window
  return {
    hasTelegram: !!w.Telegram,
    hasWebApp: !!w.Telegram?.WebApp,
    initDataUnsafe: w.Telegram?.WebApp ? JSON.stringify(w.Telegram.WebApp.initDataUnsafe || null) : null,
    injected: w.__injected || false,
    injectError: w.__injectError || null,
    session: localStorage.getItem('bfa-session-v1'),
    url: location.pathname,
  }
})
console.log(JSON.stringify(state, null, 1))
await browser.close()
server.close()
