import { expect, test } from '@playwright/test'

test('renders the app shell', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.toolbar__brand')).toHaveText('ai-doc-reviewer')
  await expect(page.getByRole('heading', { name: /把评审意见/ })).toBeVisible()
})
