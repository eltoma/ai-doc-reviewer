import { expect, test } from '@playwright/test'

declare global {
  interface Window {
    __mermaidSvg?: string
    __mermaidError?: string
    __mermaidMapped?: number
  }
}

test('maps Mermaid flowchart nodes and edges to source lines', async ({ page }) => {
  await page.goto('/spikes/mermaid.html')
  await page.waitForFunction(() =>
    Boolean(window.__mermaidMapped !== undefined || window.__mermaidError),
  )

  const result = await page.evaluate(() => {
    const nodes = Array.from(document.querySelectorAll('#out g.node')).map((element) => ({
      id: element.getAttribute('id') ?? '',
      line: element.getAttribute('data-line'),
    }))
    const edges = Array.from(document.querySelectorAll('#out path.flowchart-link')).map(
      (element) => ({
        id: element.getAttribute('data-id') ?? element.getAttribute('id') ?? '',
        line: element.getAttribute('data-line'),
      }),
    )
    return {
      error: window.__mermaidError ?? '',
      mapped: window.__mermaidMapped ?? -1,
      nodes,
      edges,
    }
  })

  expect(result.error).toBe('')
  expect(result.mapped).toBe(7)

  const node = (suffix: string) => result.nodes.find((item) => item.id.endsWith(suffix))
  expect(node('flowchart-A-0')?.line).toBe('2')
  expect(node('flowchart-B-1')?.line).toBe('2')
  expect(node('flowchart-C-3')?.line).toBe('3')
  expect(node('flowchart-D-5')?.line).toBe('4')

  const edge = (suffix: string) => result.edges.find((item) => item.id.endsWith(suffix))
  expect(edge('L_A_B_0')?.line).toBe('2')
  expect(edge('L_B_C_0')?.line).toBe('3')
  expect(edge('L_B_D_0')?.line).toBe('4')
})
