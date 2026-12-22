import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { mock, openAt } from './mock.js'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const trips = (page) => page.getByRole('dialog', { name: 'My Trips' })
const open = async (page) => page.getByRole('button', { name: 'My Trips' }).click()

test('release 5: trips save, edit, back up, restore and delete, and nothing leaves the device', async ({ page }) => {
  const log = await mock(page)
  await openAt(page)
  await expect(page.getByRole('button', { name: /^Lake Eola Ramp/ })).toBeVisible()
  await page.waitForTimeout(300)
  const before = log.length

  await open(page)
  await expect(trips(page)).toContainText('Your trips stay in this browser on this device. VeraWeave does not receive or store your journal.')
  await page.getByRole('button', { name: 'Log a trip' }).click()
  await page.getByLabel('Place', { exact: true }).fill('ZZSECRETCOVE')
  await page.getByLabel('Fishing for').fill('ZZSECRETBASS')
  await page.getByLabel('Fish caught').fill('0')
  await page.getByLabel('What happened').selectOption('turned-back')
  await page.getByLabel('Notes').fill('<b>ZZSECRETNOTE</b>')
  await page.getByLabel(/Photos/).setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG })
  await expect(page.getByAltText('Trip photo 1')).toBeVisible()
  await page.getByRole('button', { name: 'Save trip' }).click()
  await expect(trips(page)).toContainText('Trip saved on this device.')
  await expect(trips(page)).toContainText('Turned back early · 0 caught')

  await page.reload()
  await expect(page.getByRole('button', { name: /^Lake Eola Ramp/ })).toBeVisible()
  await page.waitForTimeout(800) // let the page finish loading its own forecast and map
  const afterReload = log.length
  await open(page)
  await trips(page).getByText('Details').click()
  await expect(trips(page)).toContainText('<b>ZZSECRETNOTE</b>')
  await expect(trips(page)).toContainText('Paddle 100')
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel('Hours out').fill('1.5')
  await page.getByRole('button', { name: 'Save trip' }).click()
  await expect(trips(page)).toContainText('1.5 hr')

  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()])
  const path = await file.path()
  const saved = JSON.parse(readFileSync(path, 'utf8'))
  expect(saved.trips[0]).toMatchObject({ place: 'ZZSECRETCOVE', catches: 0, hours: 1.5 })
  expect(saved.trips[0].photos[0]).toMatch(/^data:image\/jpeg/)

  await page.getByRole('button', { name: 'Delete all trips' }).click()
  await page.getByRole('button', { name: 'Delete everything' }).click()
  await expect(trips(page)).toContainText('No trips yet')
  await page.getByLabel('Import backup').setInputFiles(path)
  await page.getByRole('button', { name: 'Import 1' }).click()
  await expect(trips(page)).toContainText('ZZSECRETCOVE')
  await trips(page).getByText('Details').click()
  await expect(page.getByAltText(/Photo 1/)).toBeVisible()
  await page.getByLabel('Import backup').setInputFiles(path)
  await expect(trips(page)).toContainText('0 to add or update. 1 already here.')
  await page.getByLabel('Import backup').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') })
  await expect(page.getByRole('alert')).toContainText("isn't a Paddle & Cast backup")

  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: 'Delete for good' }).click()
  await expect(trips(page)).toContainText('No trips yet')

  expect(JSON.stringify(log)).not.toContain('ZZSECRET')
  // Opening and using the journal asks no outside service for anything new.
  expect(before).toBeGreaterThan(0)
  await page.waitForTimeout(300)
  expect(log.slice(afterReload)).toEqual([])
})

test('blocked storage keeps the entry on screen and says why', async ({ page }) => {
  await mock(page)
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { get: () => ({ open: () => { throw new DOMException('no', 'SecurityError') } }) }))
  await openAt(page)
  await open(page)
  await page.getByRole('button', { name: 'Log a trip' }).click()
  await page.getByLabel('Notes').fill('keep me')
  await page.getByRole('button', { name: 'Save trip' }).click()
  await expect(page.getByRole('alert')).toContainText('blocking storage')
  await expect(page.getByLabel('Notes')).toHaveValue('keep me')
})

test('a full device says so', async ({ page }) => {
  await mock(page)
  await page.addInitScript(() => {
    IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError') }
  })
  await openAt(page)
  await open(page)
  await page.getByRole('button', { name: 'Log a trip' }).click()
  await page.getByRole('button', { name: 'Save trip' }).click()
  await expect(page.getByRole('alert')).toContainText('out of space')
})
