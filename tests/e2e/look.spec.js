import { expect, test } from '@playwright/test'
import { mock, openAt, PLACES, WINTER } from './mock.js'

test('the bottom bar jumps along the page and shows where you are', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mock(page)
  await openAt(page)
  const bar = page.getByRole('navigation', { name: 'Sections' })
  await expect(bar.getByRole('link', { name: 'Now' })).toHaveAttribute('aria-current', 'location')
  await bar.getByRole('link', { name: 'Map' }).click()
  await expect(page.getByRole('heading', { name: 'Water nearby' })).toBeInViewport()
  await expect(bar.getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'location')
  await bar.getByRole('link', { name: 'Plan' }).click()
  await expect(page.getByRole('heading', { name: 'Plan a trip' })).toBeInViewport()
  await bar.getByRole('button', { name: 'My Trips' }).click()
  await expect(page.getByRole('dialog', { name: 'My Trips' })).toBeVisible()
})

test('a phone on its side keeps My Trips at the top instead of the bottom bar', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await mock(page)
  await openAt(page)
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeHidden()
  await expect(page.locator('header').getByRole('button', { name: 'My Trips' })).toBeVisible()
})

test('the picture shows someone paddling only when the answer is Go', async ({ page, browser }) => {
  await mock(page)
  await openAt(page)
  await expect(page.locator('.scene .bob')).toHaveCount(1)
  for (const o of [{ change: () => ({ wind_speed_10m: 16, wind_gusts_10m: 24 }) }, { now: '2026-06-11T03:30:00Z' }, { place: PLACES.marcell, now: '2026-12-22T18:00:00Z', change: () => WINTER }]) {
    const p = await (await browser.newContext()).newPage()
    await mock(p, o)
    await openAt(p, o.place)
    await expect(p.locator('#decision')).toBeVisible()
    await expect(p.locator('.scene')).toHaveCount(1)
    await expect(p.locator('.scene .bob')).toHaveCount(0)
  }
})
