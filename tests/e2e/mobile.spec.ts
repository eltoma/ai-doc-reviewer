import path from 'node:path'
import { expect, test } from '@playwright/test'
import { openPastedDocument, selectSecondParagraph } from './helpers'

test.use({ viewport: { width: 390, height: 844 } })

test('mobile: drawer, no focus steal, touch targets, and no horizontal scroll', async ({
  page,
}) => {
  await openPastedDocument(page)

  await expect(page.locator('.mobile-tabs')).toBeVisible()
  await expect(page.locator('.rail')).toHaveCount(0)
  await expect(page.locator('.sidebar')).toHaveCount(0)

  await page.getByRole('button', { name: '批注' }).click()
  await expect(page.locator('.mobile-drawer')).toBeVisible()
  await expect(page.locator('.mobile-drawer .sidebar')).toBeVisible()
  await page.getByRole('button', { name: '关闭' }).click()
  await expect(page.locator('.mobile-drawer')).toHaveCount(0)

  await selectSecondParagraph(page)
  await expect(page.locator('.bubble')).toBeVisible()
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('TEXTAREA')

  const buttonBox = await page.locator('.mobile-tabs button').first().boundingBox()
  expect(buttonBox?.height ?? 0).toBeGreaterThanOrEqual(38)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(1)

  await page.locator('.bubble__comment').fill('移动端批注')
  await page.getByRole('button', { name: '提交' }).click()
  await page.getByRole('button', { name: '批注' }).click()
  await expect(page.locator('.mobile-drawer .card__comment')).toHaveValue('移动端批注')
  const selectBox = await page.locator('.card__type-select').boundingBox()
  expect(selectBox?.height ?? 0).toBeGreaterThanOrEqual(38)
})

test('mobile directory opens the file drawer initially and closes after selection', async ({
  page,
}) => {
  await page.goto('/')
  await page
    .locator('input[webkitdirectory]')
    .first()
    .setInputFiles(path.resolve('tests/fixtures/dir'))

  await expect(page.locator('.mobile-drawer')).toBeVisible()
  await expect(page.locator('.mobile-drawer .filetree')).toContainText('one.md')

  await page.getByRole('button', { name: 'one.md' }).click()
  await expect(page.locator('.mobile-drawer')).toHaveCount(0)
  await expect(page.locator('.doc h1')).toHaveText('One')

  await page.getByRole('button', { name: '文件', exact: true }).click()
  await expect(page.locator('.mobile-drawer .filetree')).toBeVisible()
  await page.getByRole('button', { name: 'two.md' }).click()
  await expect(page.locator('.doc h1')).toHaveText('Two')
})

for (const viewport of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 768, height: 1024 },
]) {
  test(`no horizontal overflow at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await openPastedDocument(page)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)
  })
}
