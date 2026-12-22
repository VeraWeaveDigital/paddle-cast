import { expect, test } from '@playwright/test'
import { mock, openAt, PLACES, verdict, WINTER } from './mock.js'

const best = (page) => page.getByRole('region', { name: /Best places|Nearby launches/ })
const node = (id, lat, lon, tags) => ({ type: 'node', id, lat, lon, tags })

test('one word, a reason and the light left come first', async ({ page }) => {
  await mock(page)
  await openAt(page)
  await expect(verdict(page).getByText('Go', { exact: true }).first()).toBeInViewport()
  await expect(page.getByText('8 hr 49 min until last light')).toBeInViewport()
  await expect(best(page).getByRole('heading', { name: 'Best places today' })).toBeInViewport()
})

test('compares places by their own water and offers directions straight away', async ({ page }) => {
  await mock(page, {
    answers: {
      overpass: () => ({ elements: [
        node(1, 28.541, -81.38, { leisure: 'slipway', name: 'Econ River Landing', access: 'yes' }),
        node(2, 28.58, -81.38, { leisure: 'slipway', name: 'Lake Fair Ramp', access: 'yes' }),
        node(3, 28.55, -81.38, { leisure: 'slipway', name: 'Gated Lake Ramp', access: 'private' }),
      ] }),
    },
  })
  await openAt(page)
  const cards = best(page).getByRole('listitem')
  await expect(cards).toHaveCount(2)
  await expect(cards.nth(0)).toContainText('Lake Fair Ramp')
  await expect(cards.nth(0)).toContainText('Go')
  await expect(cards.nth(1)).toContainText('Caution')
  await expect(cards.nth(1)).toContainText('River current and hazards unverified')
  await expect(cards.nth(0).getByRole('link', { name: 'Google Maps directions to Lake Fair Ramp' })).toBeVisible()
  await expect(cards.nth(0).getByRole('link', { name: 'Apple Maps directions to Lake Fair Ramp' })).toBeVisible()
  await cards.nth(1).getByRole('button', { name: /Conditions at/ }).click()
  await expect(verdict(page)).toContainText('River or stream')
  await expect(best(page)).toHaveCount(0)
})

test('in the evening it plans for tomorrow, and in winter it sends nobody anywhere', async ({ page }) => {
  await mock(page, { now: '2026-06-11T02:00:00Z' })
  await openAt(page)
  await expect(best(page).getByRole('heading', { name: 'Best places on Thu' })).toBeVisible()
  const winter = await page.context().newPage()
  await mock(winter, { now: '2026-12-22T18:00:00Z', change: () => WINTER })
  await openAt(winter, PLACES.orlando)
  await expect(verdict(winter)).toContainText('Avoid')
  await expect(winter.getByRole('button', { name: /^Lake Eola Ramp/ })).toBeAttached()
  await expect(best(winter)).toHaveCount(0)
})

test.describe('map on a phone', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('one finger scrolls the page, and a pin gives directions', async ({ page }) => {
    await mock(page)
    await openAt(page)
    const map = page.locator('.leaflet-container')
    await map.scrollIntoViewIfNeeded()
    expect(await map.evaluate((e) => getComputedStyle(e).touchAction)).toBe('pan-x pan-y')
    await map.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    const box = await map.boundingBox()
    const cdp = await page.context().newCDPSession(page)
    const before = await page.evaluate(() => scrollY)
    const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y == null ? [] : [{ x: box.x + 60, y }] })
    await touch('touchStart', box.y + 250)
    for (let d = 20; d <= 200; d += 20) await touch('touchMove', box.y + 250 - d)
    await touch('touchEnd')
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 100)

    await map.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await page.locator('.pin-launch[title="Lake Eola Ramp"]').tap()
    const pop = page.locator('.leaflet-popup')
    await expect(pop.getByRole('link', { name: 'Directions to Lake Eola Ramp in Google Maps' })).toBeInViewport()
    await expect(pop.getByRole('link', { name: 'Directions to Lake Eola Ramp in Apple Maps' })).toBeInViewport()
    // The whole pop-up sits inside the map, clear of its edges.
    await expect.poll(async () => {
      const [a, b] = [await pop.boundingBox(), await map.boundingBox()]
      return a.y >= b.y && a.x >= b.x && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height
    }).toBe(true)
  })

  test('a lake sends you to its launch, never to the middle of the water', async ({ page }) => {
    await mock(page)
    await openAt(page)
    await page.getByRole('tab', { name: /Lakes and ponds/ }).click()
    await page.getByRole('button', { name: /^Lake Eola/ }).click()
    const panel = page.getByRole('tabpanel').last()
    await expect(panel).toContainText('Directions to Lake Eola Ramp, the closest launch listed on this water.')
    await expect(panel.getByRole('link', { name: /Google Maps/ })).toHaveAttribute('href', /28\.550000%2C-81\.370000/)
  })
})
