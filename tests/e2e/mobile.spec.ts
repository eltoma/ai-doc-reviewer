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
  for (let index = 0; index < 10; index += 1) await page.keyboard.press('Tab')
  expect(
    await page.evaluate(() =>
      Boolean(
        document
          .querySelector('.mobile-drawer')
          ?.contains(document.activeElement),
      ),
    ),
  ).toBe(true)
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

test('mobile navigator keeps per-tab scroll positions', async ({ page }) => {
  await page.goto('/')
  await page
    .locator('input[webkitdirectory]')
    .first()
    .setInputFiles(path.resolve('tests/fixtures'))
  await page.getByRole('button', { name: 'long-outline.md' }).click()
  await expect(page.locator('.doc h1')).toHaveText('Long outline')

  await page.locator('.mobile-tabs button[aria-label="文件"]').click()
  await page.locator('.mobile-drawer').getByRole('tab', { name: '大纲' }).click()
  await expect(page.locator('.mobile-drawer .outline')).toBeVisible()
  const drawerBody = page.locator('.mobile-drawer__body')
  await drawerBody.evaluate((element) => {
    element.scrollTop = 400
  })
  await expect
    .poll(() => drawerBody.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(300)

  await page.locator('.mobile-drawer').getByRole('tab', { name: '文件' }).click()
  await page.locator('.mobile-drawer').getByRole('tab', { name: '大纲' }).click()
  await expect
    .poll(() => drawerBody.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(300)
})

test('mobile single-file navigation opens the outline drawer', async ({ page }) => {
  await openPastedDocument(page)
  await page.locator('.mobile-tabs button[aria-label="大纲"]').click()
  await expect(page.locator('.mobile-drawer .outline')).toBeVisible()
  await expect(
    page.locator('.mobile-drawer .outline__item').first(),
  ).toContainText('示例文档')
})

test('opening the notes drawer immediately after selection suppresses the bubble', async ({
  page,
}) => {
  await openPastedDocument(page)
  await page.evaluate(() => {
    const paragraph = Array.from(document.querySelectorAll('.doc p')).find((element) =>
      element.textContent?.includes('第二段'),
    )
    if (!paragraph || !paragraph.firstChild) throw new Error('paragraph missing')
    const range = document.createRange()
    range.setStart(paragraph.firstChild, 0)
    range.setEnd(paragraph.firstChild, 4)
    const selection = window.getSelection()
    if (!selection) throw new Error('selection missing')
    selection.removeAllRanges()
    selection.addRange(range)
    paragraph.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }))
    document
      .querySelector<HTMLElement>('.mobile-tabs button[aria-label="批注"]')
      ?.click()
  })

  await expect(page.locator('.mobile-drawer')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page.locator('.bubble')).toHaveCount(0)
})

test('bubble re-clamps when the viewport shrinks', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 700 })
  await openPastedDocument(page)
  await selectSecondParagraph(page)
  await expect(page.locator('.bubble')).toBeVisible()

  await page.setViewportSize({ width: 844, height: 390 })
  await expect
    .poll(async () => {
      const bubble = await page.locator('.bubble').boundingBox()
      return Math.round((bubble?.y ?? 0) + (bubble?.height ?? 0))
    })
    .toBeLessThanOrEqual(390)
})

test('mobile toolbar stays sticky while the document scrolls', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '粘贴文本' }).first().click()
  await page
    .locator('.modal__input')
    .fill(
      ['# 长文档', ...Array.from({ length: 60 }, (_, index) => `第 ${index + 1} 段内容。`)].join(
        '\n\n',
      ),
    )
  await page.getByRole('button', { name: '打开', exact: true }).click()
  await expect(page.locator('.doc h1')).toHaveText('长文档')

  await page.evaluate(() => window.scrollTo(0, 900))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  const toolbar = await page.locator('.toolbar').boundingBox()
  const copy = await page.locator('.toolbar__copy').boundingBox()
  expect(toolbar?.y ?? -1).toBeGreaterThanOrEqual(0)
  expect(copy?.y ?? -1).toBeGreaterThanOrEqual(0)
})

test('suggestion bubble stays inside a short landscape viewport', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await openPastedDocument(page)
  await selectSecondParagraph(page)
  await expect(page.locator('.bubble')).toBeVisible()
  await page.getByRole('button', { name: '建议' }).click()
  const bubble = await page.locator('.bubble').boundingBox()
  expect(bubble?.y ?? -1).toBeGreaterThanOrEqual(0)
  expect((bubble?.y ?? 0) + (bubble?.height ?? 0)).toBeLessThanOrEqual(390)
  await expect(page.getByRole('button', { name: '提交' })).toBeVisible()
})

test('mobile navigator drawer closes after outline navigation and lands below the toolbar', async ({
  page,
}) => {
  await page.goto('/')
  await page
    .locator('input[webkitdirectory]')
    .first()
    .setInputFiles(path.resolve('tests/fixtures/dir'))
  await expect(page.locator('.mobile-drawer .filetree')).toBeVisible()
  await page.getByRole('button', { name: 'one.md' }).click()
  await expect(page.locator('.doc h1')).toHaveText('One')

  await page.locator('.mobile-tabs button[aria-label="文件"]').click()
  await page.locator('.mobile-drawer').getByRole('tab', { name: '大纲' }).click()
  await page
    .locator('.mobile-drawer .outline__item')
    .filter({ hasText: 'Section' })
    .click()
  await expect(page.locator('.mobile-drawer')).toHaveCount(0)

  const toolbar = await page.locator('.toolbar').boundingBox()
  const heading = await page.locator('.doc h2').boundingBox()
  expect(heading?.y ?? -1).toBeGreaterThan(
    (toolbar?.y ?? 0) + (toolbar?.height ?? 0) - 1,
  )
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
