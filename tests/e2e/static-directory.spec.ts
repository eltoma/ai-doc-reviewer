import path from 'node:path'
import { expect, test } from '@playwright/test'

test('static directory selection loads files and resolves images', async ({ page }) => {
  await page.goto('/')

  await page
    .locator('input[webkitdirectory]')
    .first()
    .setInputFiles(path.resolve('tests/fixtures/dir'))

  await expect(page.locator('.filetree')).toBeVisible()
  await expect(page.locator('.filetree')).toContainText('one.md')

  await page.getByRole('button', { name: 'one.md' }).click()
  await expect(page.locator('.doc h1')).toHaveText('One')
  await expect(page.locator('.doc img')).toHaveAttribute('src', /^blob:/)

  await page.locator('.adr-image-wrap').hover()
  await page.locator('.adr-image-wrap .adr-block-annotate').click()
  await expect(page.locator('.bubble')).toBeVisible()
  await page.locator('.bubble__comment').fill('静态图片批注')
  await page.getByRole('button', { name: '提交' }).click()
  await expect(page.locator('.card__comment')).toHaveValue('静态图片批注')

  await page.getByRole('button', { name: 'three.md' }).click()
  await expect(page.locator('.doc h1')).toHaveText('Three')

  // Selecting a nested file shows its path in the tree.
  await expect(page.locator('.filetree__path')).toHaveText('sub')
})

test('directory reselection invalidates an in-flight hash and clears busy', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = SubtleCrypto.prototype.digest
    SubtleCrypto.prototype.digest = function (
      this: SubtleCrypto,
      ...args: Parameters<SubtleCrypto['digest']>
    ) {
      return new Promise((resolve) => setTimeout(resolve, 800)).then(() =>
        original.apply(this, args),
      )
    }
  })

  await page.goto('/')
  const directoryInput = page.locator('input[webkitdirectory]').first()
  const directory = path.resolve('tests/fixtures/dir')

  await directoryInput.setInputFiles(directory)
  await expect(page.locator('.filetree')).toContainText('one.md')
  await page.getByRole('button', { name: 'one.md' }).click()
  await expect(page.locator('.toolbar__busy')).toBeVisible()

  // Replace the pending document before its hash resolves.
  await directoryInput.setInputFiles(directory)
  await expect(page.locator('.toolbar__busy')).toHaveCount(0)
  await page.waitForTimeout(1000)

  await expect(page.locator('.doc--empty')).toBeVisible()
  await expect(page.locator('.doc h1')).toHaveCount(0)
  await expect(page.locator('.toolbar__busy')).toHaveCount(0)

  await page.getByRole('button', { name: 'one.md' }).click()
  await expect(page.locator('.doc h1')).toHaveText('One')
  await expect(page.locator('.toolbar__busy')).toHaveCount(0)
})
