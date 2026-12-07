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

test('renders local diagrams with line-level anchors and resolves images', async ({
  page,
}) => {
  const fixture = path.resolve('tests/fixtures/diagrams/doc.md')
  await page.goto(`${server.url}?path=${encodeURIComponent(fixture)}`)
  await expect(page.locator('.doc h1')).toHaveText('Diagrams')

  await expect(page.locator('.adr-diagram svg')).toHaveCount(3, { timeout: 30000 })

  await expect(
    page.locator('.adr-diagram[data-lang="mermaid"] svg g.node[data-line]'),
  ).toHaveCount(2)
  expect(
    await page.locator('.adr-diagram[data-lang="plantuml"] svg [data-line]').count(),
  ).toBeGreaterThan(0)
  expect(
    await page.locator('.adr-diagram[data-lang="dot"] svg [data-line]').count(),
  ).toBeGreaterThan(0)

  await expect(
    page.locator('.adr-diagram[data-lang="mermaid"] > .adr-block-annotate'),
  ).toHaveCount(0)

  await page
    .locator('.adr-diagram[data-lang="mermaid"] svg g.node[data-line]')
    .first()
    .click()
  await expect(page.locator('.bubble')).toBeVisible()
  await page.locator('.bubble__comment').fill('图节点批注')
  await page.getByRole('button', { name: '提交' }).click()
  await expect(page.locator('.card__comment').first()).toHaveValue('图节点批注')

  await page
    .locator('.adr-diagram[data-lang="plantuml"] svg [data-line] text')
    .first()
    .click()
  await expect(page.locator('.bubble')).toBeVisible()
  await page.locator('.bubble__comment').fill('PlantUML 批注')
  await page.getByRole('button', { name: '提交' }).click()
  await expect(page.locator('.card__comment').nth(1)).toHaveValue('PlantUML 批注')

  const image = page.locator('.doc img')
  await expect(image).toHaveAttribute('src', /^\/api\/asset\?path=/)
  await page.locator('.adr-image-wrap').hover()
  await page.locator('.adr-image-wrap .adr-block-annotate').click()
  await expect(page.locator('.bubble')).toBeVisible()
  await page.locator('.bubble__comment').fill('图片批注')
  await page.getByRole('button', { name: '提交' }).click()
  await expect(page.locator('.card__comment').nth(2)).toHaveValue('图片批注')
})

test('falls back to source blocks when a diagram fails to render', async ({ page }) => {
  const fixture = path.resolve('tests/fixtures/diagrams/invalid.md')
  await page.goto(`${server.url}?path=${encodeURIComponent(fixture)}`)
  await expect(page.locator('.doc h1')).toHaveText('Invalid diagrams')
  await expect(page.locator('.adr-diagram--source')).toHaveCount(2, { timeout: 30000 })

  await page.locator('.adr-diagram--source .adr-block-annotate').first().click()
  await expect(page.locator('.bubble')).toBeVisible()
  await page.locator('.bubble__comment').fill('降级批注')
  await page.getByRole('button', { name: '提交' }).click()
  await expect(page.locator('.card__comment')).toHaveValue('降级批注')
})
