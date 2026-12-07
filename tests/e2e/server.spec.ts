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

test('server form loads a document from ?path= and annotates it', async ({ page }) => {
  const fixture = path.resolve('tests/fixtures/server-doc.md')
  await page.goto(`${server.url}?path=${encodeURIComponent(fixture)}`)
  await expect(page.locator('.doc h1')).toHaveText('Server Doc')
  await expect(page.locator('.toolbar__doc')).toContainText('tests/fixtures/server-doc.md')

  await page.evaluate(() => {
    const doc = document.querySelector('.doc')
    if (!doc) throw new Error('missing doc')
    const paragraph = Array.from(doc.querySelectorAll('p')).find((element) =>
      element.textContent?.includes('Server form paragraph'),
    )
    const text = paragraph?.firstChild
    if (!text) throw new Error('missing paragraph')
    const range = document.createRange()
    range.setStart(text, 0)
    range.setEnd(text, 5)
    const selection = window.getSelection()
    if (!selection) throw new Error('missing selection')
    selection.removeAllRanges()
    selection.addRange(range)
    doc.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }))
  })

  await expect(page.locator('.bubble')).toBeVisible()
  await page.locator('.bubble__comment').fill('服务端批注')
  await page.getByRole('button', { name: '提交' }).click()
  await expect(page.locator('.card__comment')).toHaveValue('服务端批注')
  await expect(page.locator('.adr-marked')).toHaveCount(1)
})
