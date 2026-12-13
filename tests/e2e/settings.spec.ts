import { expect, test } from '@playwright/test'
import { openPastedDocument } from './helpers'

function railWidth(page: import('@playwright/test').Page) {
  return page
    .locator('.rail-wrap')
    .boundingBox()
    .then((box) => box?.width ?? 0)
}

test('annotation rail width can be preset, adjusted, and persists', async ({ page }) => {
  await openPastedDocument(page)
  const rail = page.locator('.rail-wrap')
  const grip = page.locator('.rail__grip')
  await expect(grip).toBeVisible()
  expect(await railWidth(page)).toBeGreaterThan(300)

  await page.locator('.sidebar__width').selectOption('640')
  await expect
    .poll(() => railWidth(page))
    .toBeGreaterThan(450)

  await grip.focus()
  await page.keyboard.press('ArrowRight')
  const narrowed = await railWidth(page)
  expect(narrowed).toBeLessThan(520)

  await page.reload()
  await openPastedDocument(page)
  const persisted = await railWidth(page)
  expect(Math.abs(persisted - narrowed)).toBeLessThan(4)
  await expect(rail).toBeVisible()

  await grip.focus()
  await page.keyboard.press('Home')
  await expect.poll(() => railWidth(page)).toBeLessThan(300)
})

test('dragging the separator widens the annotation rail and persists', async ({
  page,
}) => {
  await openPastedDocument(page)
  const before = await railWidth(page)
  const grip = page.locator('.rail__grip')
  const box = await grip.boundingBox()
  if (!box) throw new Error('missing separator')
  const y = box.y + box.height / 2

  await page.mouse.move(box.x + box.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(box.x - 70, y, { steps: 8 })
  await page.mouse.up()

  const dragged = await railWidth(page)
  expect(dragged).toBeGreaterThan(before + 40)

  await page.reload()
  await openPastedDocument(page)
  await expect
    .poll(() => railWidth(page))
    .toBeGreaterThan(before + 40)
  expect(Math.abs((await railWidth(page)) - dragged)).toBeLessThan(4)
})

test('a wide saved rail is clamped to keep the document readable', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'adr:settings',
      JSON.stringify({
        version: 1,
        viewMode: 'preview',
        navigatorTab: 'files',
        annotationWidth: 640,
        remoteDiagrams: false,
      }),
    )
  })
  await page.setViewportSize({ width: 1280, height: 800 })
  await openPastedDocument(page)

  const doc = page.locator('.doc')
  const rail = page.locator('.rail-wrap')
  expect((await doc.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(420)
  expect((await rail.boundingBox())?.width ?? 0).toBeLessThanOrEqual(520)

  await page.setViewportSize({ width: 1101, height: 800 })
  await expect
    .poll(async () => (await doc.boundingBox())?.width ?? 0)
    .toBeGreaterThanOrEqual(420)
  expect((await rail.boundingBox())?.width ?? 0).toBeLessThanOrEqual(420)
})

test('a clamped rendered width does not overwrite the stored preference', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'adr:settings',
      JSON.stringify({
        version: 1,
        viewMode: 'preview',
        navigatorTab: 'files',
        annotationWidth: 640,
        remoteDiagrams: false,
      }),
    )
  })
  await page.setViewportSize({ width: 1280, height: 800 })
  await openPastedDocument(page)
  const rail = page.locator('.rail-wrap')
  expect((await rail.boundingBox())?.width ?? 0).toBeLessThan(600)
  expect((await rail.boundingBox())?.width ?? 0).toBeGreaterThan(400)

  // A click without a drag must not persist the viewport-clamped value.
  await page.locator('.rail__grip').click()
  await page.setViewportSize({ width: 1600, height: 800 })
  await expect
    .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0))
    .toBeGreaterThan(600)

  // Widening while clamped is a visual no-op and keeps the 640 preference.
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect
    .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0))
    .toBeLessThan(600)
  const grip = page.locator('.rail__grip')
  await grip.focus()
  await page.keyboard.press('ArrowLeft')
  await page.setViewportSize({ width: 1600, height: 800 })
  await expect
    .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0))
    .toBeGreaterThan(600)

  // A small clamped drag is also a no-op and keeps the preference.
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect
    .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0))
    .toBeLessThan(600)
  const box = await grip.boundingBox()
  if (!box) throw new Error('missing separator')
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 - 20, y, { steps: 4 })
  await page.mouse.up()
  await page.setViewportSize({ width: 1600, height: 800 })
  await expect
    .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0))
    .toBeGreaterThan(600)

  // An explicit preset is honored even when the rail is currently clamped.
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect
    .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0))
    .toBeLessThan(600)
  await page.locator('.sidebar__width').selectOption('640')
  await page.setViewportSize({ width: 1600, height: 800 })
  await expect
    .poll(async () => Math.round((await rail.boundingBox())?.width ?? 0))
    .toBeGreaterThan(600)
  expect(Math.round((await rail.boundingBox())?.width ?? 0)).toBeLessThan(660)
})

test('documents open when localStorage is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      Storage.prototype[method] = () => {
        throw new Error('storage denied')
      }
    }
  })
  await openPastedDocument(page)
  await expect(page.locator('.doc h1')).toHaveText('示例文档')
})

test('invalid settings fall back to defaults', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('adr:settings', 'not json')
  })
  await openPastedDocument(page)
  const width = await railWidth(page)
  expect(width).toBeGreaterThan(300)
  expect(width).toBeLessThan(400)
  await expect(page.locator('.sidebar')).toBeVisible()
})
