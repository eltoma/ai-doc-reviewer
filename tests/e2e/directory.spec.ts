import path from 'node:path'
import { expect, test } from '@playwright/test'
import { startServer, type RunningServer } from './serverFixture'

test.beforeEach(async ({ context, browserName }) => {
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  }
})

let server: RunningServer

test.beforeAll(async () => {
  server = await startServer()
})

test.afterAll(async () => {
  await server.stop()
})

async function selectOneParagraph(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    const doc = document.querySelector('.doc')
    if (!doc) throw new Error('missing doc')
    const paragraph = Array.from(doc.querySelectorAll('p')).find((element) =>
      element.textContent?.includes('One paragraph'),
    )
    const text = paragraph?.firstChild
    if (!text) throw new Error('missing paragraph')
    const range = document.createRange()
    range.setStart(text, 0)
    range.setEnd(text, 3)
    const selection = window.getSelection()
    if (!selection) throw new Error('missing selection')
    selection.removeAllRanges()
    selection.addRange(range)
    doc.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }))
  })
}

for (const viewport of [
  { width: 820, height: 1180 },
  { width: 1024, height: 768 },
  { width: 844, height: 390 },
]) {
  test(`compact directory layout stays readable at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    const directory = path.resolve('tests/fixtures/dir')
    await page.goto(`${server.url}?dir=${encodeURIComponent(directory)}`)

    await expect(page.locator('.mobile-drawer .filetree')).toBeVisible()
    await page.getByRole('button', { name: 'one.md' }).click()
    await expect(page.locator('.mobile-drawer')).toHaveCount(0)
    await expect(page.locator('.doc h1')).toHaveText('One')
    const doc = await page.locator('.doc').boundingBox()
    expect(doc?.width ?? 0).toBeGreaterThan(600)
  })
}

test('directory mode lists files, keeps per-file drafts, and shows the outline', async ({
  page,
  browserName,
}) => {
  const directory = path.resolve('tests/fixtures/dir')
  await page.goto(`${server.url}?dir=${encodeURIComponent(directory)}`)

  await expect(page.locator('.filetree')).toBeVisible()
  await expect(page.locator('.filetree')).toContainText('one.md')
  await expect(page.locator('.filetree')).toContainText('two.md')

  await page.getByRole('button', { name: 'one.md' }).click()
  await expect(page.locator('.doc h1')).toHaveText('One')
  await page.getByRole('tab', { name: '大纲' }).click()
  await expect(page.locator('.outline')).toContainText('One')
  await page.getByRole('tab', { name: '文件' }).click()

  await selectOneParagraph(page)
  await expect(page.locator('.bubble')).toBeVisible()
  await page.locator('.bubble__comment').fill('目录批注')
  await page.getByRole('button', { name: '提交' }).click()
  await expect(page.locator('.card')).toHaveCount(1)

  await page.getByRole('button', { name: 'two.md' }).click()
  await expect(page.locator('.doc h1')).toHaveText('Two')
  await expect(page.locator('.card')).toHaveCount(0)

  await page.getByRole('button', { name: 'one.md' }).click()
  await expect(page.locator('.card')).toHaveCount(1)
  await expect(page.locator('.card__comment')).toHaveValue('目录批注')

  await page.locator('.toolbar__copy').click()
  if (browserName === 'chromium') {
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toContain('path: one.md')
    const oneReview = await page.evaluate(() => navigator.clipboard.readText())
    expect(oneReview).toContain('目录批注')
    expect(oneReview).toContain('## R1')
  }

  await page.getByRole('button', { name: 'two.md' }).click()
  await expect(page.locator('.doc h1')).toHaveText('Two')
  if (browserName === 'chromium') {
    await page.locator('.toolbar__copy').click()
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toContain('path: two.md')
    const twoReview = await page.evaluate(() => navigator.clipboard.readText())
    expect(twoReview).not.toContain('## R1')
  }

  await page.getByRole('button', { name: /sub/ }).click()
  await page.getByRole('button', { name: 'three.md' }).click()
  await expect(page.locator('.doc h1')).toHaveText('Three')

  // Selecting a nested file shows its path in the tree.
  await expect(page.locator('.filetree__path')).toHaveText('sub')
})
