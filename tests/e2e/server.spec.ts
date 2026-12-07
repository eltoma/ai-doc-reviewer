import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'

let serverProcess: ChildProcessWithoutNullStreams | undefined
let serverUrl = ''
let registryDirectory = ''

test.beforeAll(async () => {
  registryDirectory = await mkdtemp(path.join(os.tmpdir(), 'adr-server-e2e-'))
  serverProcess = spawn(
    process.execPath,
    [path.resolve('bin/ai-doc-reviewer.js'), 'serve', '--json'],
    {
      cwd: process.cwd(),
      env: { ...process.env, AI_DOC_REVIEWER_REGISTRY_DIR: registryDirectory },
    },
  )

  const payload = await new Promise<{ ok: boolean; data: { url: string } }>(
    (resolve, reject) => {
      let buffer = ''
      const timeout = setTimeout(() => reject(new Error('server start timeout')), 15000)
      serverProcess?.stdout.on('data', (chunk: Buffer) => {
        buffer += chunk.toString()
        const line = buffer.split('\n')[0]
        if (!line) return
        try {
          const parsed = JSON.parse(line) as { ok: boolean; data: { url: string } }
          clearTimeout(timeout)
          resolve(parsed)
        } catch {
          // wait for the complete line
        }
      })
      serverProcess?.stderr.on('data', (chunk: Buffer) => {
        reject(new Error(chunk.toString()))
      })
    },
  )
  expect(payload.ok).toBe(true)
  serverUrl = payload.data.url
})

test.afterAll(async () => {
  serverProcess?.kill('SIGTERM')
  await new Promise((resolve) => setTimeout(resolve, 300))
  await rm(registryDirectory, { recursive: true, force: true })
})

test('server form loads a document from ?path= and annotates it', async ({ page }) => {
  const fixture = path.resolve('tests/fixtures/server-doc.md')
  await page.goto(`${serverUrl}?path=${encodeURIComponent(fixture)}`)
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
