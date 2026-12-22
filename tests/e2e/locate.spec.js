import { expect, test } from '@playwright/test'
import { mock, PLACES } from './mock.js'

const HERE = { latitude: 28.54, longitude: -81.38 }
const header = (page) => page.locator('header').first()
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('paddlecast.location.v1')))
const keep = (page, place) => page.addInitScript((l) => localStorage.getItem('paddlecast.location.v1') || localStorage.setItem('paddlecast.location.v1', JSON.stringify(l)), place)
/** Stands in for a browser whose permission question is still on screen until `answer` is called. */
const pending = (page) =>
  page.addInitScript(() => {
    window.asked = 0
    navigator.geolocation.getCurrentPosition = (ok, no) => {
      window.asked++
      window.answer = (at) => (at ? ok({ coords: at }) : no({ code: 1 }))
    }
  })

test('a first visit asks for location straight away, then opens there', async ({ page }) => {
  await mock(page)
  await pending(page)
  await page.goto('/')
  await expect(page.getByText('Finding where you are')).toBeVisible()
  expect(await page.evaluate(() => window.asked)).toBe(1)
  await page.evaluate((h) => window.answer(h), HERE)
  await expect(header(page)).toContainText('Testville, FL')
  await expect(header(page)).toContainText('Your current location')
  await expect(page.locator('#decision')).toContainText('Great paddling weather')
})

test('a place looked up before gives way to where you are now', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation(HERE)
  await mock(page)
  await keep(page, { ...PLACES.marcell, source: 'zip' })
  await page.goto('/')
  await expect(header(page)).toContainText('Testville, FL')
  await expect(page.getByText('Marcell')).toHaveCount(0)
  expect((await saved(page)).source).toBe('gps')
})

test('the earlier place is one tap away while waiting, and the fallback when refused', async ({ page }) => {
  await mock(page)
  await pending(page)
  await keep(page, { ...PLACES.orlando, source: 'zip' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Show Orlando, FL instead' }).click()
  await expect(header(page)).toContainText('Orlando, FL')
  await page.evaluate((h) => window.answer(h), { latitude: 47.6, longitude: -93.7 })
  await page.waitForTimeout(300)
  await expect(header(page)).toContainText('Orlando, FL')
  await page.reload()
  await expect(page.getByText('Finding where you are')).toBeVisible()
  await page.evaluate(() => window.answer(null))
  await expect(header(page)).toContainText("We couldn't get your location")
  await expect(header(page)).toContainText('Orlando, FL')
})

test('the last GPS spot shows while checking, and moves only if you did', async ({ page }) => {
  await mock(page)
  await pending(page)
  await keep(page, { ...PLACES.orlando, source: 'gps' })
  await page.goto('/')
  await expect(header(page)).toContainText('Checking where you are now')
  await page.evaluate((h) => window.answer(h), HERE)
  await expect(header(page)).toContainText('Orlando, FL')
  await expect(header(page)).toContainText('Your current location')
  await page.reload()
  await expect(header(page)).toContainText('Checking where you are now')
  await page.evaluate((h) => window.answer(h), { latitude: 28.6, longitude: -81.38 })
  await expect(header(page)).toContainText('Testville, FL')
})

test('a late position never interrupts something you started', async ({ page }) => {
  await mock(page)
  await pending(page)
  await keep(page, { ...PLACES.orlando, source: 'gps' })
  await page.goto('/')
  await page.getByRole('button', { name: 'My Trips' }).click()
  await expect(page.getByRole('dialog', { name: 'My Trips' })).toBeVisible()
  await page.evaluate((h) => window.answer(h), { latitude: 28.6, longitude: -81.38 })
  await page.waitForTimeout(300)
  await expect(page.getByRole('dialog', { name: 'My Trips' })).toBeVisible()
  await expect(header(page)).toContainText('Orlando, FL')
})

test('you can search a zip code while the permission question is open', async ({ page }) => {
  await mock(page)
  await pending(page)
  await page.goto('/')
  await page.getByLabel('Zip code or town').fill('32801')
  await page.getByLabel('Zip code or town').press('Enter')
  await expect(header(page)).toContainText('Orlando, FL')
})

test('zip links show the linked place without asking for location', async ({ page }) => {
  await mock(page)
  await pending(page)
  await page.goto('/?zip=32801')
  await expect(header(page)).toContainText('Orlando, FL')
  expect(await page.evaluate(() => window.asked)).toBe(0)
})
