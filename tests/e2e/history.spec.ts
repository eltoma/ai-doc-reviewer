import os from 'node:os'
import path from 'node:path'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { createAnnotation, openPastedDocument } from './helpers'
import { startServer, type RunningServer } from './serverFixture'

let server: RunningServer

test.beforeAll(async () => {
  server = await startServer()
})

test.afterAll(async () => {
  await server.stop()
})

test('static documents reopen from history with their drafts', async ({ page }) => {
  await openPastedDocument(page)
  await createAnnotation(page, '历史批注')

  await page.getByRole('button', { name: '返回首页' }).click()
  const history = page.locator('.history')
  await expect(history).toBeVisible()
  await expect(history.locator('.history__name')).toHaveText('粘贴的文档.md')
  await expect(history.locator('.history__meta')).toContainText('1 条批注')

  await page.reload()
  await expect(page.locator('.history')).toBeVisible()
  await page.locator('.history__open').click()
  await expect(page.locator('.doc h1')).toHaveText('示例文档')
  await expect(page.locator('.card')).toHaveCount(1)
  await expect(page.locator('.card__comment')).toHaveValue('历史批注')

  await page.getByRole('button', { name: '返回首页' }).click()
  await page.locator('.history__remove').click()
  await expect(page.locator('.history')).toHaveCount(0)
})

test('history can be cleared from the home screen', async ({ page }) => {
  await openPastedDocument(page)
  await page.getByRole('button', { name: '返回首页' }).click()
  await expect(page.locator('.history')).toBeVisible()
  await page.locator('.history__clear').click()
  await expect(page.locator('.history')).toHaveCount(0)
})

test('server history reopens the latest file content', async ({ page }) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'adr-history-'))
  const file = path.join(directory, 'history.md')
  try {
    await writeFile(file, '# 版本一\n\n正文一。\n')
    await page.goto(`${server.url}?path=${encodeURIComponent(file)}`)
    await expect(page.locator('.doc h1')).toHaveText('版本一')

    await page.getByRole('button', { name: '返回首页' }).click()
    await expect(page.locator('.history')).toBeVisible()

    await writeFile(file, '# 版本二\n\n正文二。\n')
    await page.locator('.history__open').click()
    await expect(page.locator('.doc h1')).toHaveText('版本二')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
