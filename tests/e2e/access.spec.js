import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { mock, openAt, PLACES, verdict, WINTER } from './mock.js'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']
const check = async (page) => {
  await page.waitForTimeout(500) // let the entrance animation finish
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).exclude('.leaflet-control-attribution').analyze()
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.html.slice(0, 160))])).toEqual([])
}
const noSideways = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

test('no accessibility violations on any main screen', async ({ page }) => {
  await mock(page)
  await page.goto('/')
  await check(page)
  await openAt(page)
  await page.getByRole('button', { name: /^Econ River Landing/ }).click()
  await check(page)
  await page.getByRole('button', { name: 'Check conditions here' }).click()
  await expect(verdict(page)).toContainText('No matching gauge')
  await check(page)
  await page.getByRole('button', { name: 'My Trips' }).click()
  await page.getByRole('button', { name: 'Log a trip' }).click()
  await check(page)
})

test('no accessibility violations in the winter warning', async ({ page }) => {
  await mock(page, { change: () => WINTER, now: '2026-12-22T18:00:00Z' })
  await openAt(page, PLACES.marcell)
  await check(page)
  await page.getByRole('button', { name: 'Fair enough' }).click()
  await check(page)
})

for (const [w, h] of [[320, 568], [360, 740], [390, 844], [430, 932], [844, 390], [1280, 800]]) {
  test(`fits ${w} by ${h} with a long place name`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    await mock(page)
    await openAt(page, { ...PLACES.orlando, name: 'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch, FL' })
    await page.getByRole('button', { name: /^Lake Eola Ramp/ }).click()
    await noSideways(page)
    // Nothing is cut off inside the score cards or the place name.
    expect(await page.locator('#decision .card, header button').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.slice(0, 60)))).toEqual([])
  })
}

test('still fits with text at 200%', async ({ page }) => {
  await mock(page)
  await openAt(page)
  await page.addStyleTag({ content: 'html{font-size:200%}' })
  await page.getByRole('button', { name: /^Lake Eola Ramp/ }).click()
  await noSideways(page)
})

test('tabs, chart and dialogs work from the keyboard', async ({ page }) => {
  await mock(page)
  await openAt(page)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to conditions' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(verdict(page)).toBeFocused()

  const today = page.getByRole('tab', { name: /Today/ })
  await today.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('tab', { name: /Thu/ })).toBeFocused()
  await expect(page.getByRole('tab', { name: /Thu/ })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('End')
  await expect(page.getByRole('tab', { name: /Fri/ })).toBeFocused()
  await page.keyboard.press('Home')
  await expect(today).toBeFocused()

  const chart = page.getByRole('group', { name: /Scores by hour/ })
  await expect(chart.locator('button[tabindex="0"]')).toHaveCount(1)
  await chart.locator('button[tabindex="0"]').focus()
  await page.keyboard.press('ArrowRight')
  await expect(chart.locator(':focus')).toHaveAttribute('aria-label', /^1 PM: Paddle 100 Great, Bite/)
  await page.keyboard.press('Home')
  await expect(chart.locator(':focus')).toHaveAttribute('aria-label', '12 AM: Paddle Too dark, Bite Too dark')

  const change = page.getByRole('button', { name: /Orlando, FL/ })
  await change.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  for (let i = 0; i < 8; i++) await page.keyboard.press('Tab')
  expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('dialog'))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(change).toBeFocused()
})
