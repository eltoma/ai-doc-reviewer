import { describe, expect, it } from 'vitest'
import { renderMarkdown } from '../../src/md/render'

describe('Shiki rendering', () => {
  it('highlights fenced code and keeps line attrs', async () => {
    const html = await renderMarkdown('# T\n\n```ts\nconst x: number = 1\n```')

    expect(html).toContain('class="shiki')
    expect(html).toMatch(/<pre[^>]*data-line="3"/)
    expect(html).toMatch(/<pre[^>]*data-line-end="5"/)
  })

  it('falls back to a plain code block for unknown languages', async () => {
    const html = await renderMarkdown('```unknownlang\nx\n```')

    expect(html).toContain('language-unknownlang')
    expect(html).not.toContain('class="shiki')
  })
})
