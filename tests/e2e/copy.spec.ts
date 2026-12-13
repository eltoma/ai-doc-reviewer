import { expect, test } from '@playwright/test'
import { createAnnotation, openPastedDocument } from './helpers'

test.beforeEach(async ({ context, browserName }) => {
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  }
})

test.skip(
  ({ browserName }) => browserName !== 'chromium',
  'Only Chromium exposes clipboard reads to automation',
)

test('copies REVIEW.md with document order and consumer protocol', async ({ page }) => {
  await openPastedDocument(page)
  await createAnnotation(page, '复制测试')

  await page.locator('.toolbar__copy').click()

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
  await page.locator('.toolbar__copy').click()

  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('schema: review/v1')

  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  expect(clipboard).toContain('contentHash:')
  expect(clipboard).not.toContain('## R1')
  expect(clipboard).toContain('## 消费约定')
})

test('confirms a successful copy in the toolbar', async ({ page }) => {
  await openPastedDocument(page)
  const copyButton = page.locator('.toolbar__copy')
  await copyButton.click()

  await expect(copyButton).toHaveText('已复制')
  await expect(page.getByRole('status')).toHaveText('REVIEW.md 已复制到剪贴板')
  await expect(copyButton).toHaveText('复制 REVIEW.md', { timeout: 4000 })
})

test('manual copy dialog fits a short landscape viewport', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'clipboard', {
      get: () => undefined,
      configurable: true,
    })
    document.execCommand = () => false
  })
  await openPastedDocument(page)
  await createAnnotation(page, '短视口复制测试')
  await page.locator('.toolbar__copy').click()

  const panel = await page.locator('.copy-dialog').boundingBox()
  expect(panel?.y ?? -1).toBeGreaterThanOrEqual(0)
  expect((panel?.y ?? 0) + (panel?.height ?? 0)).toBeLessThanOrEqual(390)
  await expect(page.getByRole('button', { name: '关闭' })).toBeVisible()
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
  await createAnnotation(page, '手动复制测试')
  await page.locator('.toolbar__copy').click()

  await expect(page.locator('.copy-dialog')).toBeVisible()
  await expect(page.locator('.copy-dialog textarea')).toHaveValue(/schema: review\/v1/)
  const text = await page.locator('.copy-dialog textarea').inputValue()
  expect(text).toContain('  path: 粘贴的文档.md')
  expect(text).toContain('## R1 · fix · lines 5–5')
  expect(text).toContain('手动复制测试')
  expect(text).toContain('orphan')
})
