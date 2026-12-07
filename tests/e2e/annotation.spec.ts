import { expect, test } from '@playwright/test'

const documentText = [
  '# 示例文档',
  '',
  '第一段内容，用来测试批注。',
  '',
  '第二段内容，选择这一段。',
].join('\n')

async function openPastedDocument(page: import('@playwright/test').Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '粘贴文本' }).first().click()
  await page.locator('.modal__input').fill(documentText)
  await page.getByRole('button', { name: '打开', exact: true }).click()
  await expect(page.locator('.doc h1')).toHaveText('示例文档')
}

async function selectSecondParagraph(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    const doc = document.querySelector('.doc')
    if (!doc) throw new Error('missing doc')
    const paragraph = Array.from(doc.querySelectorAll('p')).find((element) =>
      element.textContent?.includes('第二段'),
    )
    const text = paragraph?.firstChild
    if (!text) throw new Error('missing paragraph text')
    const range = document.createRange()
    range.setStart(text, 0)
    range.setEnd(text, 4)
    const selection = window.getSelection()
    if (!selection) throw new Error('missing selection')
    selection.removeAllRanges()
    selection.addRange(range)
    doc.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }))
  })
}

test('edits, switches type, navigates, and deletes annotations', async ({ page }) => {
  await openPastedDocument(page)
  await selectSecondParagraph(page)
  await page.locator('.bubble__comment').fill('第一条')
  await page.getByRole('button', { name: '提交' }).click()

  await page.locator('.card__comment').fill('修改后的批注')
  await expect(page.locator('.card__comment')).toHaveValue('修改后的批注')

  await page.locator('.card__type-select').selectOption('suggestion')
  await expect(page.locator('.card__replacement')).toBeVisible()

  await page.locator('.card__head').click()
  await expect(page.locator('.adr-marked.adr-flash')).toHaveCount(1)

  await page.getByRole('button', { name: '删除' }).click()
  await expect(page.locator('.card')).toHaveCount(0)
  await expect(page.locator('.sidebar__empty')).toBeVisible()
  await expect(page.locator('.adr-marked')).toHaveCount(0)
})

test('creates an annotation, marks the source, and restores the draft', async ({ page }) => {
  await openPastedDocument(page)
  await selectSecondParagraph(page)

  await expect(page.locator('.bubble')).toBeVisible()
  await page.locator('.bubble__comment').fill('这段需要补充例子')
  await page.getByRole('button', { name: '提交' }).click()

  await expect(page.locator('.card')).toHaveCount(1)
  await expect(page.locator('.card__comment')).toHaveValue('这段需要补充例子')
  await expect(page.locator('.adr-marked')).toHaveCount(1)

  await page.reload()
  await openPastedDocument(page)
  await expect(page.locator('.card')).toHaveCount(1)
  await expect(page.locator('.card__comment')).toHaveValue('这段需要补充例子')
})
