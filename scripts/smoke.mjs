import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { extname, resolve } from 'node:path'
import assert from 'node:assert/strict'
const server = createServer((req, res) => {
  try {
    const path = req.url === '/game/' ? 'index.html' : req.url.slice(6)
    if (!req.url.startsWith('/game/') || path.includes('..')) throw Error()
    const file = readFileSync(resolve('dist', path))
    res.setHeader(
      'Content-Type',
      {
        '.js': 'application/javascript',
        '.html': 'text/html',
        '.css': 'text/css',
        '.svg': 'image/svg+xml',
        '.json': 'application/json',
        '.png': 'image/png',
        '.webmanifest': 'application/manifest+json',
        '.woff2': 'font/woff2',
      }[extname(path)] || 'application/octet-stream',
    )
    res.end(file)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const url = process.env.DEV_URL || 'http://127.0.0.1:' + server.address().port + '/game/'
const browser = await chromium.launch({
  channel: process.env.BROWSER || 'msedge',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e)
  })
  page.on('console', (e) => {
    if (e.type() === 'error') {
      errors.push(e.text())
      console.error(e.text())
    }
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  page.setDefaultTimeout(5500)

  await page.goto(url)
  const ready = () => page.locator('#status[data-state=running]').waitFor()
  await ready()
  await page.keyboard.down('d')
  await page.waitForFunction(
    () => Number(document.querySelector('output').textContent.split(' ')[1]) > 160,
  )
  await page.keyboard.up('d')
  await page.keyboard.press('Escape')
  await page.locator('#status[data-state=paused]').waitFor()
  const position = await page.locator('output').textContent()
  await page.locator('#save').click()
  await page.waitForFunction(() => !!localStorage.getItem('fault-starter.1'))
  await page.reload()
  await ready()
  await page.waitForFunction((t) => document.querySelector('output').textContent === t, position)
  for (let i = 0; i < 3; i++) {
    await page.locator('#reset').click()
    await page.waitForFunction(() =>
      document.querySelector('output').textContent.startsWith('X 144 '),
    )
    await page.keyboard.press('Escape')
    await page.locator('#status[data-state=paused]').waitFor()
    await page.locator('#pause').click()
    await ready()
  }
  const canvas = await page.locator('canvas').boundingBox()
  const x = (n) => canvas.x + (n * canvas.width) / 960
  const y = (n) => canvas.y + (n * canvas.height) / 480
  const at = (px, py) =>
    page.waitForFunction(
      ([px, py]) => {
        const [a, b] = document.querySelector('output').textContent.match(/\d+/g).map(Number)
        return Math.abs(a - px) <= 2 && Math.abs(b - py) <= 2
      },
      [px, py],
    )
  await page.mouse.click(x(208), y(300))
  await at(208, 360)
  await page.mouse.move(x(208), y(344))
  await page.mouse.down()
  await page.mouse.move(x(520), y(184), { steps: 6 })
  await at(520, 200)
  await page.mouse.up()
  await at(520, 360)
  await page.mouse.move(x(520), y(344))
  await page.mouse.down()
  await page.mouse.move(canvas.x - 5, y(220))
  await page.mouse.up()
  await at(14, 360)
  console.log('Mouse click, drag, gravity and capture outside canvas passed')
  const boxAt = (px, py) =>
    page.waitForFunction(
      ([px, py]) => {
        const [a, b] = document.querySelector('#box-position').textContent.match(/\d+/g).map(Number)
        return Math.abs(a - px) <= 2 && Math.abs(b - py) <= 2
      },
      [px, py],
    )
  await boxAt(756, 340)
  await page.waitForTimeout(800)
  await page.mouse.click(x(756), y(340))
  await page.waitForFunction(
    () => Number(document.querySelector('#box-position').textContent.split('Y ')[1]) < 290,
  )
  await boxAt(756, 340)
  await page.waitForTimeout(800)
  await page.mouse.move(x(756), y(340))
  await page.mouse.down()
  await page.mouse.move(x(410), y(120), { steps: 5 })
  await boxAt(410, 120)
  await page.mouse.up()
  await boxAt(410, 340)
  await at(14, 360)
  console.log('Box impulse, mouse capture and ground collision passed')
  const mobile = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 600, height: 380 },
  })
  mobile.on('pageerror', (e) => errors.push(e.message))
  await mobile.goto(url)
  await mobile.locator('#status[data-state=running]').waitFor()
  await mobile.locator('[data-action=dash]').tap()
  await mobile.waitForFunction(
    () => Number(document.querySelector('output').textContent.split(' ')[1]) > 144,
    null,
    { timeout: 4000 },
  )
  assert.deepEqual(errors, [])
  console.log('Static hosting, movement, pause, save/reload, restart and touch passed')
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
}
