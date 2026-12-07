import { expect, test } from '@playwright/test'
import { createAnnotation, openPastedDocument, selectSecondParagraph } from './helpers'

test('edits, switches type, navigates, and deletes annotations', async ({ page }) => {
  await openPastedDocument(page)
  await createAnnotation(page, '第一条')

  await page.locator('.card__comment').fill('修改后的批注')
  await expect(page.locator('.card__comment')).toHaveValue('修改后的批注')

  await page.locator('.card__type-select').selectOption('suggestion')
  await expect(page.locator('.card__replacement')).toBeVisible()

  await page.locator('.card__head').click()
  await expect(page.locator('.adr-marked.adr-flash')).toHaveCount(1)

  await page.locator('.card').hover()
  await expect(page.locator('.adr-connector line')).toHaveAttribute('x2', /\d/)
  await page.locator('.sidebar__head').hover()
  await expect(page.locator('.adr-connector')).toHaveCount(0)

  await page.getByRole('button', { name: '删除' }).click()
  await expect(page.locator('.card')).toHaveCount(0)
  await expect(page.locator('.sidebar__empty')).toBeVisible()
  await expect(page.locator('.adr-marked')).toHaveCount(0)
})

test('creates an annotation, marks the source, and restores the draft', async ({ page }) => {
  await openPastedDocument(page)
  await createAnnotation(page, '这段需要补充例子')

  await expect(page.locator('.card')).toHaveCount(1)
  await expect(page.locator('.card__comment')).toHaveValue('这段需要补充例子')
  await expect(page.locator('.adr-marked')).toHaveCount(1)

  await page.reload()
  await openPastedDocument(page)
  await expect(page.locator('.card')).toHaveCount(1)
  await expect(page.locator('.card__comment')).toHaveValue('这段需要补充例子')
})

test('blocks copy when a non-highlight comment is empty', async ({ page }) => {
  await openPastedDocument(page)
  await selectSecondParagraph(page)
  await page.getByRole('button', { name: '标记' }).click()
  await page.getByRole('button', { name: '提交' }).click()

  await expect(page.locator('.card')).toHaveCount(1)
  await expect(page.getByRole('button', { name: '复制 REVIEW.md' })).toBeEnabled()

  await page.locator('.card__type-select').selectOption('fix')
  await expect(page.getByRole('button', { name: '复制 REVIEW.md' })).toBeDisabled()
  await expect(page.locator('.app__error')).toContainText('批注正文为空')

  await page.locator('.card__comment').fill('补上正文')
  await expect(page.getByRole('button', { name: '复制 REVIEW.md' })).toBeEnabled()
})

test('keeps a selection ready for an annotation after the bubble is cancelled', async ({ page }) => {
  await openPastedDocument(page)
  await selectSecondParagraph(page)
  await expect(page.locator('.bubble')).toBeVisible()
  await page.getByRole('button', { name: '取消' }).click()
  await expect(page.locator('.bubble')).toHaveCount(0)
  await expect(page.locator('.card')).toHaveCount(0)
})
