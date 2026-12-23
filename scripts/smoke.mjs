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
    if (r.status() >= 400) console.error(r.url())
  })
  page.setDefaultTimeout(5500)
  const click = (text) => page.getByRole('button', { name: text, exact: true }).click()
  await page.goto(url)
  await page.locator('.home').waitFor()
  await page.waitForTimeout(650)
  await page.screenshot({ path: '.preview-menu.png' })
  await click('Start adventure')
  await page.locator('.hud').waitFor()
  await page.waitForTimeout(700)
  await page.screenshot({ path: '.preview-game.png' })
  console.log('Game loaded')
  await page.keyboard.down('d')
  await page.waitForFunction(() => document.querySelector('.prompt')?.textContent.includes('Talk'))
  await page.keyboard.up('d')
  await page.keyboard.press('e')
  await click('Skip')
  await click('I’ll help')
  await page.getByText('Gather sparks 0/3').waitFor()
  await page.keyboard.press('Escape')
  await click('Save progress')
  await click('Main menu')
  await click('EN')
  await page.getByText('Tiếp tục').waitFor()
  await page.reload()
  await click('VI')
  await click('Continue')
  await page.getByText('Gather sparks 0/3').waitFor()
  for (let i = 0; i < 3; i++) {
    await click('Pause')
    await click('Restart level')
    await click('Confirm')
    await page.getByText('Visit the keeper').waitFor()
    await page.waitForTimeout(160)
  }
  await page.evaluate(() => {
    window.keys = new Set()
    navigator.getGamepads = () => [
      {
        axes: [0, 0],
        buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: window.keys.has(i) })),
      },
    ]
  })
  async function pad(i) {
    await page.evaluate((i) => window.keys.add(i), i)
    await page.waitForTimeout(125)
    await page.evaluate((i) => window.keys.delete(i), i)
    await page.waitForTimeout(125)
  }
  await pad(9)
  await page.getByText('Paused', { exact: true }).waitFor()
  await pad(13)
  await pad(0)
  await page.locator('.grid').waitFor()
  await pad(1)
  await pad(1)
  await page.locator('.hud').waitFor()
  console.log(
    'Keyboard, dialogue, save, restore, languages, restarts and simulated controller passed',
  )
  if (process.env.ROUTE) {
    const key = page.keyboard
    const prompt = (label) =>
      page.waitForFunction(
        (label) => document.querySelector('.prompt')?.textContent.includes(label),
        label,
        { timeout: 15000 },
      )
    const go = async () => {
      for (const code of ['d', 'j', 'Shift']) await key.down(code)
    }
    const stop = async () => {
      for (const code of ['d', 'j', 'Shift', 'Space']) await key.up(code)
    }
    await key.down('d')
    await prompt('Talk')
    await key.up('d')
    await key.press('e')
    await click('Skip')
    await click('I’ll help')
    await go()
    await page.waitForFunction(
      () => JSON.parse(localStorage.getItem('ew.slot1'))?.checkpoint >= 0,
      null,
      { timeout: 15000 },
    )
    await key.down('Space')
    await prompt('Pull lever')
    await stop()
    await key.press('e')
    await page.getByText('Gate powered').waitFor()
    await key.down('d')
    await prompt('Talk')
    await key.up('d')
    await key.press('e')
    await click('Skip')
    await click('Take key')
    await key.down('d')
    await prompt('Open gate')
    await key.press('e')
    await page.getByText('Beacon lit').waitFor()
    await stop()
    console.log('End-to-end coast clear passed')
  }
  const mobile = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 1,
  })
  mobile.on('pageerror', (e) => errors.push(e.message))
  await mobile.goto(url)
  await mobile.getByText('Start adventure').tap()
  await mobile.locator('.stick').waitFor()
  const session = await mobile.context().newCDPSession(mobile)
  const box = await mobile.locator('.stick').boundingBox()
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: box.x + box.width * 0.84, y: box.y + box.height * 0.5 }],
  })
  await mobile
    .waitForFunction(() => document.querySelector('.prompt')?.textContent.includes('Talk'), null, {
      timeout: 4000,
    })
    .catch(async (e) => {
      await mobile.screenshot({ path: '.preview-touch.png' })
      throw e
    })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await mobile.locator('.talk').tap()
  await mobile.locator('.dialogue').waitFor()
  console.log('Emulated touch movement and interaction passed')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
}
