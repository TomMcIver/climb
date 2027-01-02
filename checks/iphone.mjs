// Exercise the production iPhone web bundle. Only the WebKit camera reply is simulated.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { devices, webkit } from 'playwright'
import { preview } from 'vite'

let server, browser
before(async () => {
  server = await preview({
    build: { outDir: 'ios/Climb/Web' },
    preview: { host: '127.0.0.1', port: 0, open: false },
  })
  browser = await webkit.launch()
})
after(async () => {
  await browser?.close()
  await server?.close()
})

async function phone(t, native, device = 'iPhone 16 Pro') {
  const page = await browser.newPage({ ...devices[device], locale: 'en-NZ', timezoneId: 'Pacific/Auckland' })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(5000)
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  if (native) await page.addInitScript(native)
  const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' })
  const tap = (name) => button(name).tap()
  const field = (name) => page.getByLabel(name, { exact: true })
  const add = async (query) => {
    await field('Add a food').fill(query)
    await page.locator('.food-pick button').first().tap()
  }
  await page.goto(server.resolvedUrls.local[0])
  await tap('Create hunter')
  await field('Name').fill('Alex')
  await tap('Continue')
  await field('Height in cm · optional').fill('175')
  await tap('Enter the climb')
  return { page, button, tap, field, add }
}

function plateCamera() {
  window.webkit = { messageHandlers: { climbDepth: { postMessage: async ({ mode }) => {
    if (mode !== 'meal') throw new Error('Wrong scan mode')
    const canvas = document.createElement('canvas')
    canvas.width = 120
    canvas.height = 160
    const context = canvas.getContext('2d')
    context.fillStyle = 'white'
    context.fillRect(0, 0, 120, 160)
    const millimetres = Array(120 * 160).fill(500)
    for (const left of [22, 74]) {
      context.fillStyle = 'brown'
      context.fillRect(left, 68, 24, 24)
      for (let y = 68; y < 92; y++) millimetres.fill(480, y * 120 + left, y * 120 + left + 24)
    }
    return { width: 120, height: 160, fx: 120, fy: 120, cx: 60, cy: 80, millimetres, image: canvas.toDataURL('image/jpeg') }
  } } } }
}

async function mark(target, points, width, height) {
  await target.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const rect = await target.boundingBox()
  for (const [x, y] of points) {
    await target.tap({ position: { x: x * rect.width / width, y: y * rect.height / height } })
  }
}

test('two portions from one depth photo plus oil survive reload, including totals and ranges', async (t) => {
  const { page, tap, add, button } = await phone(t, plateCamera)
  await tap('Fuel')
  await tap('Measure a meal')
  await add('white rice')
  assert.equal(await button('LiDAR').getAttribute('aria-pressed'), 'true')
  await tap('Scan with LiDAR')
  const photo = button('Mark the depth photo')
  const rice = [[20, 66], [48, 66], [48, 94], [20, 94]]
  await mark(photo, [[20, 40], [100, 40], [60, 120], ...rice], 120, 160)
  assert.match(await page.getByRole('status').innerText(), /128.3 g · 167 kcal/)
  await tap('Use volume')
  await add('chicken breast')
  await tap('Use same plate')
  await mark(photo, rice, 120, 160)
  assert.match(await page.getByRole('alert').innerText(), /overlaps/)
  assert.equal(await button('Use volume').isDisabled(), true)
  await tap('Clear marks')
  await mark(photo, [[72, 66], [100, 66], [100, 94], [72, 94]], 120, 160)
  await tap('Use volume')
  await add('olive oil')
  await tap('Save meal')
  await page.locator('.scanner-sheet').waitFor({ state: 'detached' })
  await page.reload()
  await tap('Fuel')
  assert.equal(await page.locator('.hero-card h1').innerText(), '616 kcal')
  const today = await page.locator('.hero-card').innerText()
  assert.match(today, /Range \d+–\d+ kcal/)
  assert.match(today, /36 g carbs/)
  assert.match(today, /21 g fat/)
  await page.locator('.history-list summary').first().tap()
  const details = await page.locator('.history-list').first().innerText()
  assert.match(details, /LiDAR · 128.3 g/)
  assert.match(details, /Spoons · 13.5 g/)
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(localStorage)), /millimetres|base64|outlines/)
})

test('top and side photos calibrate separately, rescale and clear stale measurements on a retake', async (t) => {
  const { page, button, add, field, tap } = await phone(t, null, 'iPhone SE')
  await tap('Fuel')
  await tap('Scan')
  await add('white rice')
  assert.equal(await button('LiDAR').count(), 0)
  await field('Plate or bowl diameter, cm').fill('20')
  const photo = async (label) => {
    await field(label + ' photo').setInputFiles('public/apple-touch-icon.png')
    await page.getByAltText(label + ' view of the meal').evaluate((el) => el.decode())
  }
  await photo('Top')
  await photo('Side')
  const top = button('Mark top photo')
  const side = button('Mark side photo')
  const square = [[40, 40], [60, 40], [60, 60], [40, 60]]
  await mark(top, [[10, 50], [90, 50], ...square], 100, 100)
  await mark(side, [[15, 50], [85, 50], [45, 50], [55, 43]], 100, 100)
  const area = field('Food area, cm²')
  const height = field('Peak height from the side, cm')
  assert.ok(Math.abs(Number(await area.inputValue()) - 25) < 2)
  // 7% vertical rise against a 70% diameter. A sideways tap offset adds no height.
  assert.ok(Math.abs(Number(await height.inputValue()) - 2) < 0.18, await height.inputValue())
  await field('Plate or bowl diameter, cm').fill('30')
  assert.ok(Math.abs(Number(await area.inputValue()) - 56.25) < 4)
  assert.ok(Math.abs(Number(await height.inputValue()) - 3) < 0.25)
  assert.equal(await button('Save meal').isEnabled(), true)
  await photo('Top')
  assert.equal(await area.inputValue(), '')
  assert.equal(await button('Save meal').isDisabled(), true)
  await mark(top, [[10, 50], [90, 50], ...square], 100, 100)
  assert.equal(await button('Save meal').isEnabled(), true)
  await photo('Side')
  assert.equal(await height.inputValue(), '')
  assert.equal(await button('Save meal').isDisabled(), true)
  await height.fill('3,0')
  await field('Share of plate, %').fill('25')
  assert.equal(await area.inputValue(), '176.7')
  await field('Plate or bowl diameter, cm').fill('20')
  assert.equal(await area.inputValue(), '78.5')
  await tap('Save meal')
  assert.equal(await page.locator('.hero-card h1').innerText(), '106 kcal')
})

test('permission errors and cancellation keep scale inputs usable and pieces remain independent', async (t) => {
  const { page, field, tap, button, add } = await phone(t, () => {
    let denied = true
    window.webkit = { messageHandlers: { climbDepth: { postMessage: async () => {
      if (denied) {
        denied = false
        throw new Error('Camera access is off. Enable Camera for Climb in Settings.')
      }
      return null
    } } } }
  })
  await tap('Fuel')
  await tap('Scan')
  await add('white rice')
  await tap('Weighed')
  await field('Scale, grams').fill('180')
  await tap('LiDAR')
  await tap('Scan with LiDAR')
  assert.match(await page.getByRole('alert').innerText(), /Settings/)
  await tap('Scan with LiDAR')
  assert.equal(await page.getByRole('alert').count(), 0)
  await tap('Weighed')
  assert.equal(await field('Scale, grams').inputValue(), '180')
  await add('salmon')
  assert.equal(await button('LiDAR').count(), 0)
  await field('Scale, grams').fill('Infinity')
  assert.equal(await button('Save meal').isDisabled(), true)
  await tap('Remove')
  await add('egg')
  await field('1 large egg').fill('2')
  await tap('Save meal')
  assert.equal(await page.locator('.hero-card h1').innerText(), '389 kcal')
  await page.locator('.history-list summary').tap()
  page.once('dialog', (dialog) => dialog.accept())
  await tap('Delete')
  assert.equal(await page.locator('.hero-card h1').innerText(), '0 kcal')
})

test('full body scan checks height, reviews two outlines and saves only the selected circumference', async (t) => {
  const { page, tap, button, field } = await phone(t, () => {
    const grid = (span) => {
      const millimetres = Array(120 * 160).fill(2800)
      for (let y = 15; y < 145; y++) millimetres.fill(1620, y * 120 + 60 - span / 2, y * 120 + 60 + span / 2)
      return { width: 120, height: 160, fx: 130, fy: 130, cx: 60, cy: 80, millimetres }
    }
    window.webkit = { messageHandlers: { climbDepth: { postMessage: async ({ mode, heightCm }) => {
      if (mode !== 'full' || heightCm !== 175) throw new Error('Incorrect body parameters')
      return { empty: grid(0), front: grid(24), side: grid(16) }
    } } } }
  })
  await tap('Body')
  await tap('Scan with LiDAR')
  await field('Standing height in cm · required').fill('')
  assert.equal(await button('Open rear camera').isDisabled(), true)
  await field('Standing height in cm · required').fill('175')
  await tap('Open rear camera')
  await tap('Mark front view')
  assert.equal(await button('Review measurements').isDisabled(), true)
  await tap('Mark side view')
  await tap('Review measurements')
  const girth = await field('Waist (cm)').inputValue()
  assert.ok(Number(girth) > 83 && Number(girth) < 87, girth)
  await tap('Save measurements')
  await page.reload()
  await tap('Body')
  const history = await page.locator('.body-entry').innerText()
  assert.ok(history.includes('Waist · ' + girth + ' cm'), history)
  assert.doesNotMatch(history, /fat estimate|Hips|Chest/)
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(localStorage)), /millimetres|base64|rows/)
  await tap('Log with a tape')
  await field('Waist (cm)').fill('86,5')
  await tap('Save measurements')
  assert.equal(await page.locator('.body-entry').count(), 2)
  assert.match(await page.locator('.body-entry').first().innerText(), /86.5 cm/)
})

test('a weighed food from a kJ label is reusable after reload without inventing a LiDAR density', async (t) => {
  const { page, tap, button, field, add } = await phone(t, plateCamera)
  await tap('Fuel')
  await tap('Scan')
  await field('Add a food').fill('Cocoa clusters')
  await tap('Use nutrition label')
  await tap('kJ')
  await field('Energy, kJ').fill('1673.6')
  await field('Protein, g').fill('10')
  await field('Carbs, g').fill('65')
  await field('Fat, g').fill('250')
  assert.equal(await button('Add labelled food').isDisabled(), true)
  await field('Fat, g').fill('11')
  await tap('Add labelled food')
  assert.equal(await button('LiDAR').count(), 0)
  await field('Scale, grams').fill('50')
  await tap('Save meal')
  assert.equal(await page.locator('.hero-card h1').innerText(), '200 kcal')
  await page.reload()
  await tap('Fuel')
  await tap('Scan')
  await add('cocoa')
  await field('Scale, grams').fill('75')
  await tap('Save meal')
  assert.equal(await page.locator('.hero-card h1').innerText(), '500 kcal')
})

test('a failed meal save shows a retry action instead of silently losing the meal', async (t) => {
  const { page, tap, field, add } = await phone(t)
  await tap('Fuel')
  await tap('Scan')
  await add('salmon')
  await field('Scale, grams').fill('100')
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function () { throw new DOMException('Storage full', 'QuotaExceededError') }
    window.restoreStorage = () => { Storage.prototype.setItem = original }
  })
  await tap('Save meal')
  assert.match(await page.getByRole('alert').innerText(), /not saved/i)
  await page.evaluate(() => window.restoreStorage())
  await tap('Retry save')
  await page.reload()
  await tap('Fuel')
  assert.equal(await page.locator('.hero-card h1').innerText(), '206 kcal')
})
