import path from 'node:path'
import { expect, test } from '@playwright/test'
import { startServer, type RunningServer } from './serverFixture'

let server: RunningServer

test.beforeAll(async () => {
  server = await startServer()
})

test.afterAll(async () => {
  await server.stop()
})

test('a long outline stays on the left and never pushes annotations down', async ({
  page,
}) => {
  const fixture = path.resolve('tests/fixtures/long-outline.md')
  await page.goto(`${server.url}?path=${encodeURIComponent(fixture)}`)
  await expect(page.locator('.doc h1')).toHaveText('Long outline')
  await expect(page.locator('.navigator .outline__item').first()).toBeVisible()
  expect(await page.locator('.navigator .outline__item').count()).toBeGreaterThan(20)
  await expect(page.locator('.rail .outline')).toHaveCount(0)
  await expect(page.locator('.rail .sidebar')).toBeVisible()

  const navigator = await page.locator('.navigator').boundingBox()
  const rail = await page.locator('.rail-wrap').boundingBox()
  const sidebar = await page.locator('.rail .sidebar').boundingBox()
  expect(Math.abs((navigator?.y ?? 0) - (rail?.y ?? 0))).toBeLessThan(4)
  expect((sidebar?.y ?? 9999) - (rail?.y ?? 0)).toBeLessThan(40)

  // The outline title stays fixed while the list scrolls.
  const navBody = page.locator('.navigator__body')
  const title = page.locator('.navigator__title')
  await expect(title).toBeVisible()
  const titleBefore = await title.boundingBox()
  await navBody.evaluate((element) => {
    element.scrollTop = 300
  })
  await page.waitForTimeout(100)
  const titleAfter = await title.boundingBox()
  expect(Math.abs((titleAfter?.y ?? 0) - (titleBefore?.y ?? 0))).toBeLessThan(2)
  await navBody.evaluate((element) => {
    element.scrollTop = 0
  })

  // The outline also navigates the source view.
  await page.getByRole('button', { name: '源码' }).click()
  await expect(page.locator('.doc--source')).toBeVisible()
  await expect(page.locator('.source__line').first()).toBeVisible()
  await page.locator('.navigator .outline__item').last().click()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
})

test('directory navigator switches between the file tree and the outline', async ({
  page,
}) => {
  const directory = path.resolve('tests/fixtures/dir')
  await page.goto(`${server.url}?dir=${encodeURIComponent(directory)}`)
  await expect(page.locator('.filetree')).toBeVisible()

  await page.getByRole('tab', { name: '大纲' }).click()
  await expect(page.locator('.navigator__empty')).toBeVisible()
  await page.getByRole('tab', { name: '文件' }).click()
  await page.getByRole('button', { name: 'one.md' }).click()
  await expect(page.locator('.doc h1')).toHaveText('One')

  await page.getByRole('tab', { name: '大纲' }).click()
  await expect(page.locator('.navigator .outline')).toContainText('One')
  const navigator = await page.locator('.navigator').boundingBox()
  const rail = await page.locator('.rail-wrap').boundingBox()
  expect((rail?.x ?? 0) - (navigator?.x ?? 0)).toBeGreaterThan(200)

  // Switching tabs keeps the file tree's expansion state.
  await page.getByRole('tab', { name: '文件' }).click()
  const sub = page
    .locator('.filetree')
    .getByRole('button', { name: 'sub', exact: true })
  await sub.click()
  await expect(sub).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('tab', { name: '大纲' }).click()
  await page.getByRole('tab', { name: '文件' }).click()
  await expect(sub).toHaveAttribute('aria-expanded', 'true')
})

test('navigator and annotation panels collapse and persist', async ({ page }) => {
  const fixture = path.resolve('tests/fixtures/long-outline.md')
  await page.goto(`${server.url}?path=${encodeURIComponent(fixture)}`)
  await expect(page.locator('.doc h1')).toHaveText('Long outline')
  await expect(page.locator('.navigator')).toBeVisible()
  await expect(page.locator('.rail-wrap')).toBeVisible()
  const fullDocWidth = (await page.locator('.doc').boundingBox())?.width ?? 0

  await page.getByRole('button', { name: '隐藏导航' }).click()
  await expect(page.locator('.navigator')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '显示导航' })).toBeVisible()
  expect((await page.locator('.doc').boundingBox())?.width ?? 0).toBeGreaterThan(
    fullDocWidth,
  )

  await page.getByRole('button', { name: '隐藏批注' }).click()
  await expect(page.locator('.rail-wrap')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '显示批注' })).toBeVisible()

  await page.reload()
  await expect(page.locator('.doc h1')).toHaveText('Long outline')
  await expect(page.locator('.navigator')).toHaveCount(0)
  await expect(page.locator('.rail-wrap')).toHaveCount(0)

  await page.getByRole('button', { name: '显示导航' }).click()
  await expect(page.locator('.navigator')).toBeVisible()
  await page.getByRole('button', { name: '显示批注' }).click()
  await expect(page.locator('.rail-wrap')).toBeVisible()
})

test('switching views keeps the position inside long blocks', async ({ page }) => {
  const fixture = path.resolve('tests/fixtures/long-block.md')
  await page.goto(`${server.url}?path=${encodeURIComponent(fixture)}`)
  await expect(page.locator('.doc h1')).toHaveText('Long block')
  await expect(page.locator('.doc pre')).toBeVisible()

  await page.evaluate(() => {
    const pre = document.querySelector('.doc pre')
    if (!pre) throw new Error('missing fence')
    const rect = pre.getBoundingClientRect()
    window.scrollTo(0, window.scrollY + rect.top + rect.height / 2 - 90)
  })
  await page.getByRole('button', { name: '源码' }).click()
  await expect(page.locator('.doc--source')).toBeVisible()

  const visibleLine = await page.evaluate(() => {
    const lines = Array.from(document.querySelectorAll('.source__line'))
    const hit = lines.find(
      (element) => element.getBoundingClientRect().bottom > 90,
    )
    return Number(hit?.getAttribute('data-line'))
  })
  expect(visibleLine).toBeGreaterThan(30)

  await page.evaluate(() => {
    document
      .querySelector('.source__line[data-line="70"]')
      ?.scrollIntoView({ block: 'start' })
  })
  await page.getByRole('button', { name: '预览' }).click()
  await expect(page.locator('.doc h1')).toHaveText('Long block')

  const visibleFenceLine = await page.evaluate(() => {
    const pre = document.querySelector('.doc pre')
    if (!pre) return null
    const rect = pre.getBoundingClientRect()
    const x = rect.left + 24
    const y = Math.min(Math.max(100, rect.top + 4), rect.bottom - 4)
    const doc = document as unknown as {
      caretRangeFromPoint?: (x: number, y: number) => Range | null
      caretPositionFromPoint?: (
        x: number,
        y: number,
      ) => { offsetNode: Node; offset: number } | null
    }
    const range = doc.caretRangeFromPoint?.(x, y)
    const position = range ? null : doc.caretPositionFromPoint?.(x, y)
    const node = range?.startContainer ?? position?.offsetNode
    if (!node) return null
    const offset = range?.startOffset ?? position?.offset ?? 0
    const text = node.textContent ?? ''
    const start = text.lastIndexOf('\n', Math.max(0, offset - 1)) + 1
    const end = text.indexOf('\n', offset)
    return text.slice(start, end === -1 ? undefined : end).trim()
  })
  const visibleNumber = Number(/^line\s+(\d+)$/.exec(visibleFenceLine ?? '')?.[1])
  expect(Number.isFinite(visibleNumber)).toBe(true)
  expect(visibleNumber).toBeGreaterThan(50)
  expect(visibleNumber).toBeLessThan(78)
})
