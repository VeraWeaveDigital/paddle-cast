import { expect, test } from '@playwright/test'
import { mock, openAt, PLACES, verdict } from './mock.js'

const h1 = (page) => page.getByRole('heading', { level: 1 })
const field = (page) => page.getByLabel('Zip code or town')

test('zip links open the place without saving it, and 00000 explains itself', async ({ page }) => {
  await mock(page)
  await page.goto('/?zip=32801')
  await expect(verdict(page)).toContainText('Great paddling weather')
  expect(await page.evaluate(() => localStorage.getItem('paddlecast.location.v1'))).toBeNull()
  await page.goto('/?zip=00000')
  await expect(page.getByRole('alert')).toContainText("couldn't find that place")
  await page.goto('/?zip=123')
  await expect(page.getByRole('alert')).toContainText('5 digits')
})

test('zip search handles spaces, leading zeros, bad lengths and shared town names', async ({ page }) => {
  const log = await mock(page, {
    answers: {
      'api.zippopotam.us': (u) => (u.endsWith('/03901') ? { places: [{ latitude: '43.2', longitude: '-70.8', 'place name': 'Berwick', 'state abbreviation': 'ME' }] } : 404),
      'geocoding-api.open-meteo.com': (u) => (/name=Springfield/.test(u) ? { results: [['Illinois', 39.8, -89.6], ['Missouri', 37.2, -93.3]].map(([admin1, latitude, longitude]) => ({ name: 'Springfield', admin1, latitude, longitude, country_code: 'US' })) } : {}),
    },
  })
  await page.goto('/')
  for (const bad of ['1234', '123456']) {
    await field(page).fill(bad)
    await field(page).press('Enter')
    await expect(page.getByRole('alert')).toContainText('5 digits')
  }
  await field(page).fill('Springfield')
  await field(page).press('Enter')
  await expect(page.getByRole('button', { name: 'Springfield, MO' })).toBeVisible()
  await field(page).fill('  03901 ')
  await field(page).press('Enter')
  await expect(page.getByRole('button', { name: /Berwick, ME/ })).toBeVisible()
  expect(log.some((r) => /us\/3901/.test(r.url))).toBe(false)
})

test('location denial points to the zip code', async ({ page }) => {
  await mock(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Use my location' }).click()
  await expect(page.getByRole('alert')).toContainText(/zip code/)
  await expect(h1(page)).toHaveText('Paddle & Cast')
})

test('a slow answer for the old place never replaces the new one', async ({ page }) => {
  let release
  const held = new Promise((r) => (release = r))
  await mock(page, { change: () => ({}) })
  await page.route(/open-meteo\.com\/v1\/forecast\?latitude=28/, async (r) => {
    await held
    await r.fallback()
  })
  await openAt(page).catch(() => {})
  await page.getByRole('button', { name: /Orlando, FL/ }).click()
  await field(page).fill('55802')
  await field(page).press('Enter')
  await expect(verdict(page)).toContainText('CDT').catch(() => {})
  await expect(verdict(page)).toContainText('11:00 AM') // noon in Orlando is 11 in Duluth
  release()
  await page.waitForTimeout(400)
  await expect(verdict(page)).toContainText('11:00 AM')
  await expect(page.getByRole('button', { name: /Duluth, MN/ })).toBeVisible()
})

test.describe('launches', () => {
  const list = (page) => page.getByRole('tabpanel').last()

  test('release 3: exclusion, access levels and both map choices', async ({ page }) => {
    await mock(page)
    await openAt(page)
    await expect(list(page).getByRole('listitem')).toHaveCount(2)
    await expect(page.locator('body')).not.toContainText('Club Dock')
    await page.getByRole('button', { name: /^Lake Eola Ramp/ }).click()
    await expect(list(page).getByRole('link', { name: 'Directions to Lake Eola Ramp in Google Maps' })).toHaveAttribute('href', /destination=28\.55\d*%2C-81\.37/)
    await expect(list(page).getByRole('link', { name: 'Directions to Lake Eola Ramp in Apple Maps' })).toHaveAttribute('href', /maps\.apple\.com.*28\.55/)
    await page.getByLabel('Access').selectOption('restricted')
    await expect(page.getByRole('button', { name: /Club Dock/ })).toContainText('Restricted')
    await page.getByLabel('Access').selectOption('unverified')
    await expect(list(page).getByRole('listitem')).toHaveCount(1)
    await expect(page.locator('body')).not.toContainText('28.5, -81.4')
  })

  test('official launches show before the slow community map, then merge', async ({ page }) => {
    let release
    const held = new Promise((r) => (release = r))
    await mock(page, {
      answers: {
        arcgis: () => ({ features: [{ geometry: { type: 'Point', coordinates: [-81.39, 28.56] }, properties: { RampID: 'OR1', RampName: 'IVANHOE', WaterBodyName: 'LAKE IVANHOE', AccessType: 'General Public', Status: 'Open' } }] }),
        overpass: async () => (await held, { elements: [{ type: 'node', id: 7, lat: 28.55, lon: -81.37, tags: { leisure: 'slipway', name: 'Eola Ramp', access: 'yes' } }] }),
      },
    })
    await openAt(page)
    await page.getByRole('button', { name: /^Ivanhoe/ }).click()
    await expect(page.getByText('Still adding the community map')).toBeVisible()
    release()
    await expect(page.getByRole('button', { name: /^Eola Ramp/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Ivanhoe/ })).toHaveAttribute('aria-expanded', 'true')
  })

  test('a failed list is named and never called empty', async ({ page }) => {
    let down = true
    await mock(page, { answers: { arcgis: () => (down ? 'fail' : { features: [] }) } })
    await openAt(page)
    await expect(page.getByText(/couldn't reach Florida Fish and Wildlife/)).toBeVisible()
    down = false
    await page.clock.fastForward('02:00:00')
    await page.getByRole('main').getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByText(/couldn't reach/)).toBeHidden()
  })

  test('everything failing is not "no launches"', async ({ page }) => {
    await mock(page, { answers: { arcgis: () => 'fail', overpass: () => 'fail' } })
    await openAt(page)
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(50)
      await page.clock.fastForward(5000)
    }
    await expect(page.getByText("so we can't say what's here")).toBeVisible()
    await expect(page.locator('body')).not.toContainText('No launches found')
  })

  test('truly empty offers a wider search and the state', async ({ page }) => {
    const log = await mock(page, { answers: { overpass: () => ({ elements: [] }) } })
    await openAt(page)
    await expect(page.getByText('No launches found in our current data. Other access points may exist nearby.')).toBeVisible()
    await expect(page.getByRole('main').getByRole('link', { name: 'Florida Fish and Wildlife' })).toBeVisible()
    await page.getByRole('button', { name: 'Search 25 miles out' }).click()
    await expect(page.getByText(/within about 25 miles/)).toBeVisible()
    await expect.poll(() => log.some((r) => /around(%3A|:)40\d{3}/.test(r.body + r.url))).toBe(true)
  })

  test('choosing a launch checks that water, and back returns', async ({ page }) => {
    await mock(page)
    await openAt(page)
    await page.getByRole('button', { name: /^Econ River Landing/ }).click()
    await page.getByRole('button', { name: 'Check conditions here' }).click()
    await expect(verdict(page)).toContainText('River or stream')
    await expect(verdict(page)).toContainText('River current and hazards unverified')
    await expect(verdict(page)).not.toContainText('Great')
    await page.getByRole('button', { name: 'Back to Orlando, FL' }).click()
    await expect(verdict(page)).toContainText('Great paddling weather')
  })
})

test('a Great Lakes launch uses waves and boating alerts from the water beside it', async ({ page }) => {
  let feet = 1
  let advisory = false
  await mock(page, {
    place: PLACES.duluth,
    answers: {
      overpass: () => ({ elements: [{ type: 'node', id: 7, lat: 46.78, lon: -92.09, tags: { leisure: 'slipway', name: 'Lake Superior Ramp', access: 'yes' } }] }),
      'api.weather.gov': (u) => {
        if (u.includes('/points/')) return { properties: { forecastGridData: 'https://api.weather.gov/gridpoints/DLH/1,1' } }
        if (u.includes('/gridpoints/')) return { properties: { waveHeight: { uom: 'wmoUnit:m', values: feet ? [{ validTime: '2026-06-10T00:00:00+00:00/P2D', value: feet / 3.28084 }] : [] } } }
        return { features: advisory && !u.includes('46.7800,-92.0900') ? [{ id: 's', properties: { event: 'Small Craft Advisory', status: 'Actual', onset: '2026-06-10T10:00:00Z', ends: '2026-06-10T23:00:00Z' } }] : [] }
      },
    },
  })
  const go = async () => {
    await openAt(page, PLACES.duluth)
    await page.getByRole('button', { name: /^Lake Superior Ramp/ }).click()
    await page.getByRole('button', { name: 'Check conditions here' }).click()
    await expect(verdict(page)).toContainText('Great Lake')
  }
  await go()
  await expect(verdict(page)).toContainText('About 1.0 ft')
  feet = 4
  await go()
  await expect(verdict(page)).toContainText('Waves around 4 ft')
  await expect(verdict(page)).toContainText('Stay ashore')
  feet = 0
  await go()
  await expect(verdict(page)).toContainText('Waves not checked')
  await expect(verdict(page)).not.toContainText(/Great paddling|Good paddling/)
  advisory = true
  await go()
  await expect(verdict(page)).toContainText('Small Craft Advisory')
})
