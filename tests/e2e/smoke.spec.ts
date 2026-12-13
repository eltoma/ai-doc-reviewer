import { expect, test } from '@playwright/test'

test('renders the app shell', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.toolbar__brand')).toHaveText('ai-doc-reviewer')
  await expect(page.getByRole('heading', { name: /把评审意见/ })).toBeVisible()
})

test('the home sample reads as decoration, not a closable dialog', async ({ page }) => {
  await page.goto('/')
  const proof = page.locator('.empty__proof')
  await expect(proof).toBeVisible()
  await expect(
    proof.locator('button, [role="dialog"], [aria-label*="关闭"]'),
  ).toHaveCount(0)

  await page.waitForTimeout(900)
  const style = await page
    .locator('.proof-sheet')
    .evaluate((element) => ({
      shadow: getComputedStyle(element).boxShadow,
      transform: getComputedStyle(element).transform,
    }))
  expect(style.shadow).toBe('none')
  // The fade-in settles to an identity transform; no rotation or elevation.
  expect(['none', 'matrix(1, 0, 0, 1, 0, 0)']).toContain(style.transform)

  const markBackground = await page
    .locator('.proof-sheet__text mark')
    .evaluate((element) => getComputedStyle(element).backgroundImage)
  expect(markBackground).toContain('rgba(35, 72, 232')
  expect(markBackground).toContain('rgba(242, 221, 106')

  const textBox = await page.locator('.proof-sheet__text').boundingBox()
  const noteBox = await page.locator('.proof-note').boundingBox()
  expect(noteBox?.x ?? 0).toBeGreaterThan((textBox?.x ?? 0) + 20)
  expect(Math.abs((noteBox?.y ?? 0) - (textBox?.y ?? 0))).toBeLessThan(80)
})

test('the home sample stacks instead of disappearing on narrow screens', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.locator('.empty__proof')).toBeVisible()
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(1)
})
