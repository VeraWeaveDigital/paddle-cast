import { expect, test } from '@playwright/test'
import { mock, openAt, PLACES, verdict, WINTER } from './mock.js'

const body = (page) => page.locator('body')

test('release 1: hazards and missing weather never look favorable', async ({ page }) => {
  const at = Date.parse('2026-06-10T16:00:00Z') / 1000
  let patch = {}
  await mock(page, { change: (t) => (Math.abs(t - at) < 13 * 3600 ? patch : {}) })
  for (const [p, says] of [
    [{ wind_gusts_10m: 40 }, 'Dangerous gusts, 40 mph'],
    [{ wind_speed_10m: null }, 'Missing wind'],
    [{ visibility: 100 }, 'Dense fog'],
    [{ weather_code: 95 }, 'Thunderstorms'],
    [{ temperature_2m: 30 }, 'Freezing all day'],
  ]) {
    patch = p
    await openAt(page)
    const ok = page.getByRole('button', { name: 'Fair enough' })
    if (p.temperature_2m) await ok.click()
    await expect(verdict(page)).toContainText(says)
    await expect(verdict(page)).not.toContainText(/Great|Good|\/100/)
    await expect(page.getByRole('tab', { name: /Today/ })).toContainText('No window')
  }
})

test('release 2: Orlando evening has no expired action', async ({ page }) => {
  await mock(page, { now: '2026-06-11T02:00:00Z' })
  await openAt(page)
  await expect(verdict(page)).toContainText('Too dark to paddle now.')
  await expect(verdict(page)).toContainText("Today's paddling window has ended.")
  await expect(verdict(page)).toContainText('Wednesday, Jun 10, 10:00 PM') // Orlando time, though this phone is in Los Angeles
  await expect(verdict(page)).toContainText('Next window: Thu')
  await expect(page.getByText('Ended for today')).toHaveCount(2)
})

test('release 2: Marcell in winter never invites kayak fishing', async ({ page }) => {
  await mock(page, { place: PLACES.marcell, now: '2026-12-22T18:00:00Z', change: () => WINTER })
  await openAt(page, PLACES.marcell)
  const pop = page.getByRole('dialog', { name: 'Too cold to paddle' })
  await expect(pop).toContainText('Probably not worth it.')
  await expect(pop).toContainText('Avoid launching. Ice and dangerously cold water are possible.')
  await pop.getByRole('button', { name: 'Fair enough' }).click()
  for (const reload of [false, true]) {
    if (reload) await page.reload()
    await expect(pop).toBeHidden()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Avoid launching.')
    await expect(verdict(page)).toContainText('Water conditions are unverified.')
    await expect(verdict(page)).not.toContainText('/100')
  }
  for (const d of ['Today', 'Wed', 'Thu']) {
    await page.getByRole('tab', { name: new RegExp(d) }).click()
    await expect(page.getByText('No suitable window found', { exact: true })).toHaveCount(2)
  }
})

test('release 4: one fishing assessment, and missing history is not steady', async ({ page }) => {
  await mock(page, { change: () => ({ pressure_msl: null }) })
  await openAt(page)
  await expect(page.getByLabel('Pressure')).toContainText('Trend unknown')
  await expect(body(page)).not.toContainText(/steady|fish activity/i)
  expect(await page.locator('[aria-label*="activity" i]').count()).toBe(0)
})

test('a failed refresh keeps the last forecast, and an old one stops scoring until it recovers', async ({ page }) => {
  let down = false
  let clock = Date.parse('2026-06-10T14:00:00Z')
  await mock(page, { now: '2026-06-10T14:00:00Z', clock: () => clock, answers: {} })
  await page.route('https://api.open-meteo.com/**', (r) => (down ? r.abort() : r.fallback()))
  await openAt(page)
  await expect(verdict(page)).toContainText('/100')
  down = true
  clock += 7 * 3600e3
  await page.clock.fastForward('07:00:00')
  await expect(verdict(page)).toContainText("didn't answer, so this is the last forecast we got")
  await expect(verdict(page)).toContainText('Forecast 7 hr ago')
  await expect(verdict(page)).toContainText('Forecast is out of date')
  await expect(verdict(page)).not.toContainText('/100')
  down = false
  await verdict(page).getByRole('button', { name: 'Try again' }).click()
  await expect(verdict(page)).toContainText('/100')
})

test('a first load that fails says so and can be retried', async ({ page }) => {
  let down = true
  await mock(page)
  await page.route('https://api.open-meteo.com/**', (r) => (down ? r.abort() : r.fallback()))
  await openAt(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("The forecast didn't load")
  down = false
  await page.getByRole('button', { name: 'Try again' }).first().click()
  await expect(verdict(page)).toContainText('/100')
})

test('the hour and the day roll over while the app stays open', async ({ page }) => {
  let clock = Date.parse('2026-06-11T03:50:00Z')
  await mock(page, { now: '2026-06-11T03:50:00Z', clock: () => clock })
  await openAt(page)
  await expect(verdict(page)).toContainText('Wednesday, Jun 10')
  clock += 20 * 60e3
  await page.clock.fastForward('20:00')
  await expect(verdict(page)).toContainText('Thursday, Jun 11, 12:10 AM')
  await expect(page.getByRole('tab', { name: /Today/ })).not.toContainText('Ended')
})

test('trip length and spare time change the plan, and are remembered', async ({ page }) => {
  const from = Date.parse('2026-06-10T19:00:00Z') / 1000 // storm at 3 PM
  await mock(page, { now: '2026-06-10T15:50:00Z', change: (t) => (t >= from && t < from + 6 * 3600 ? { weather_code: 95 } : {}) })
  await openAt(page)
  // Nearly noon, hazards from 2 PM: a 2 hour trip with an hour to spare can't fit.
  await expect(page.getByRole('tab', { name: /Today/ })).toContainText('Ended')
  await page.getByText('Your trip', { exact: false }).first().click()
  await page.getByLabel('Time on the water').selectOption('1')
  await expect(page.getByRole('tab', { name: /Today/ })).toContainText('Great')
  await expect(page.getByText(/Launch by 12 PM, ashore by 1 PM/).first()).toBeVisible()
  await page.reload()
  await expect(page.getByText('1 hour, 1 hour to spare, relaxed')).toBeVisible()
})

test('active official alerts lead, and a failed alert check is stated', async ({ page }) => {
  let answer = () => ({ features: [{ id: 'a', properties: { event: 'Flood Warning', status: 'Actual', onset: '2026-06-10T10:00:00Z', ends: '2026-06-10T23:00:00Z' } }] })
  await mock(page, { answers: { 'api.weather.gov': (u) => answer(u) } })
  await openAt(page)
  await expect(verdict(page)).toContainText('Stay ashore right now.')
  await expect(verdict(page).getByRole('link', { name: 'Flood Warning' })).toHaveAttribute('href', /weather\.gov/)
  answer = () => 'fail'
  await page.reload()
  await expect(verdict(page)).toContainText("Official alerts couldn't be checked")
  await expect(verdict(page)).not.toContainText('Great')
})
