import { expect, test } from '@playwright/test'
import { createAnnotation, openPastedDocument } from './helpers'

test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

test('copies REVIEW.md with document order and consumer protocol', async ({ page }) => {
  await openPastedDocument(page)
  await createAnnotation(page, '复制测试')

  await page.getByRole('button', { name: '复制 REVIEW.md' }).click()

  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('schema: review/v1')

  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  expect(clipboard).toContain('contentHash:')
  expect(clipboard).toContain('target:')
  expect(clipboard).toContain('  path: 粘贴的文档.md')
  expect(clipboard).toContain('## R1 · fix · lines 5–5')
  expect(clipboard).toContain('复制测试')
  expect(clipboard).toContain('## 消费约定')
  expect(clipboard).toContain('orphan')
})

test('copies a zero-annotation review', async ({ page }) => {
  await openPastedDocument(page)
  await page.getByRole('button', { name: '复制 REVIEW.md' }).click()

  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('schema: review/v1')

  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  expect(clipboard).toContain('contentHash:')
  expect(clipboard).not.toContain('## R1')
  expect(clipboard).toContain('## 消费约定')
})

test('shows a manual copy dialog when the clipboard is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'clipboard', {
      get: () => undefined,
      configurable: true,
    })
    document.execCommand = () => false
  })

  await openPastedDocument(page)
  await page.getByRole('button', { name: '复制 REVIEW.md' }).click()

  await expect(page.locator('.copy-dialog')).toBeVisible()
  await expect(page.locator('.copy-dialog textarea')).toHaveValue(/schema: review\/v1/)
})
