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
  } catch { res.writeHead(404, { 'content-type': 'text/html' }); res.end(await readFile(join(dist, '404.html'))) }
})
await new Promise((r) => server.listen(8979, '127.0.0.1', r))

const base = 'http://127.0.0.1:8979/byteface-academy'
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })
const page = await browser.newPage()
await page.setViewportSize({ width: 1440, height: 900 })
page.setDefaultTimeout(15000)

const login = async (role) => {
  await page.goto(base + '/login', { waitUntil: 'load' })
  await page.evaluate(() => localStorage.clear())
  await page.goto(base + '/login', { waitUntil: 'commit' })
  await page.waitForTimeout(2500)
  await page.getByRole('button', { name: /Демо-вход без Telegram/ }).click()
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: role }).first().click()
  await page.waitForTimeout(1800)
}

await login('Администратор')
await page.goto(base + '/admin', { waitUntil: 'commit' })
await page.waitForTimeout(3000)
await page.screenshot({ path: 'shots/neon-admin.png' })

await login('Ученик')
await page.goto(base + '/directions', { waitUntil: 'commit' })
await page.waitForTimeout(2500)
await page.screenshot({ path: 'shots/neon-directions.png' })

await page.goto(base + '/login', { waitUntil: 'load' })
await page.evaluate(() => localStorage.clear())
await page.goto(base + '/login', { waitUntil: 'commit' })
await page.waitForTimeout(2500)
await page.screenshot({ path: 'shots/neon-login.png' })

await browser.close()
server.close()
console.log('done')
