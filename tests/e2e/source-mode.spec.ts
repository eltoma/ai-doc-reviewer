import { expect, test } from '@playwright/test'
import {
  createAnnotation,
  documentText,
  openPastedDocument,
} from './helpers'

test('source mode shows line numbers and keeps annotation sync', async ({ page }) => {
  await openPastedDocument(page)
  await createAnnotation(page, '源码批注')
  await expect(page.locator('.adr-marked')).toHaveCount(1)

  const gradient = await page
    .locator('.adr-marked')
    .first()
    .evaluate((element) => getComputedStyle(element).backgroundImage)
  expect(gradient).toContain('rgba(35, 72, 232')
  expect(gradient).toContain('rgba(242, 221, 106')

  await page.getByRole('button', { name: '源码' }).click()
  await expect(page.locator('.doc--source')).toBeVisible()
  await expect(page.locator('.source__line')).toHaveCount(5)
  await expect(page.locator('.source__number').first()).toHaveText('1')
  await expect(page.locator('.source__line.adr-marked')).toHaveCount(1)

  // Selection in source mode is read-only: no annotation bubble appears.
  await page.evaluate(() => {
    const line = document.querySelectorAll<HTMLElement>('.source__text')[2]
    const node = line?.firstChild
    if (!node) throw new Error('missing source line')
    const range = document.createRange()
    range.setStart(node, 0)
    range.setEnd(node, 2)
    const selection = window.getSelection()
    if (!selection) throw new Error('missing selection')
    selection.removeAllRanges()
    selection.addRange(range)
    document
      .querySelector('.doc')
      ?.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }))
  })
  await expect(page.locator('.bubble')).toHaveCount(0)

  // Annotation cards still navigate to the annotated source line.
  await page.locator('.card__head').click()
  await expect(page.locator('.source__line.adr-flash')).toHaveCount(1)

  await page.reload()
  await page.getByRole('button', { name: '粘贴文本' }).first().click()
  await page.locator('.modal__input').fill(documentText)
  await page.getByRole('button', { name: '打开', exact: true }).click()
  await expect(page.locator('.doc--source')).toBeVisible()
  await page.getByRole('button', { name: '预览' }).click()
  await expect(page.locator('.doc--source')).toHaveCount(0)
  await expect(page.locator('.doc h1')).toHaveText('示例文档')
})
