import { describe, expect, it } from 'vitest'
import { renderMarkdownSync } from '../../src/md/render'

describe('image rendering', () => {
  it('keeps relative images for local resolution', () => {
    const html = renderMarkdownSync('![alt](images/pic.png)')
    expect(html).toContain('<img')
    expect(html).toContain('src="images/pic.png"')
    expect(html).toContain('alt="alt"')
  })

  it('never emits a remote image element', () => {
    const html = renderMarkdownSync(
      '![alt](https://example.com/pic.png)\n\n![proto](//example.com/pic.png)',
    )
    expect(html).not.toContain('<img')
    expect(html).toContain('远程图片已跳过')
    expect(html).toContain('https://example.com/pic.png')
  })

  it('allows inline data images', () => {
    const html = renderMarkdownSync('![dot](data:image/png;base64,AA)')
    expect(html).toContain('<img')
    expect(html).toContain('src="data:image/png;base64,AA"')
  })
})
