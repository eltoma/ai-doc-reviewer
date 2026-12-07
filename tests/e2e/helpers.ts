import { expect, type Page } from '@playwright/test'

export const documentText = [
  '# 示例文档',
  '',
  '第一段内容，用来测试批注。',
  '',
  '第二段内容，选择这一段。',
].join('\n')

export async function openPastedDocument(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '粘贴文本' }).first().click()
  await page.locator('.modal__input').fill(documentText)
  await page.getByRole('button', { name: '打开', exact: true }).click()
  await expect(page.locator('.doc h1')).toHaveText('示例文档')
}

export async function selectSecondParagraph(page: Page) {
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

export async function createAnnotation(page: Page, comment = '这段需要补充例子') {
  await selectSecondParagraph(page)
  await expect(page.locator('.bubble')).toBeVisible()
  await page.locator('.bubble__comment').fill(comment)
  await page.getByRole('button', { name: '提交' }).click()
}
