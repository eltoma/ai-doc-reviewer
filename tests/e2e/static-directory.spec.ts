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
})
