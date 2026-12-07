// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { sanitizeSvg } from '../../src/md/sanitize'

describe('sanitizeSvg', () => {
  it('removes scripts, event handlers and javascript URLs', () => {
    const clean = sanitizeSvg(`
      <svg xmlns="http://www.w3.org/2000/svg">
        <script>alert(1)</script>
        <a href="javascript:alert(2)">
          <text data-line="3" onload="alert(3)">safe label</text>
        </a>
      </svg>
    `)
    expect(clean).not.toContain('<script')
    expect(clean).not.toContain('javascript:')
    expect(clean).not.toContain('onload')
    expect(clean).toContain('data-line="3"')
    expect(clean).toContain('safe label')
  })

  it('removes remote image/use references but keeps fragments and data URLs', () => {
    const clean = sanitizeSvg(`
      <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
        <image href="https://tracker.example/pixel.png"></image>
        <use xlink:href="https://tracker.example/icon.svg#x"></use>
        <use href="#local-symbol"></use>
        <image href="data:image/png;base64,AA"></image>
      </svg>
    `)
    expect(clean).not.toContain('tracker.example')
    expect(clean).toContain('href="#local-symbol"')
    expect(clean).toContain('data:image/png;base64,AA')
  })

  it('drops foreignObject HTML, the vector DOMPurify cannot sanitize as SVG', () => {
    const clean = sanitizeSvg(`
      <svg xmlns="http://www.w3.org/2000/svg">
        <foreignObject>
          <div xmlns="http://www.w3.org/1999/xhtml">
            <img src="x" onerror="alert(1)">
            <span>label</span>
          </div>
        </foreignObject>
      </svg>
    `)
    expect(clean).not.toContain('onerror')
    expect(clean).not.toContain('foreignObject')
    expect(clean).not.toContain('label')
  })
})
