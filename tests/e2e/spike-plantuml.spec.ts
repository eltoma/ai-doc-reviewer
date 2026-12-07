import { expect, test } from '@playwright/test'

declare global {
  interface Window {
    __plantumlSvg?: string
    __plantumlError?: string
  }
}

test('PlantUML emits data-source-line with svginteractive', async ({ page }) => {
  await page.goto('/spikes/plantuml.html')
  await page.waitForFunction(() => Boolean(window.__plantumlSvg || window.__plantumlError))

  const result = await page.evaluate(() => ({
    svg: window.__plantumlSvg ?? '',
    error: window.__plantumlError ?? '',
  }))

  expect(result.error).toBe('')
  expect(result.svg).toContain('data-source-line')
  expect(result.svg.match(/data-source-line="\d+"/g)?.length ?? 0).toBeGreaterThan(0)
})
