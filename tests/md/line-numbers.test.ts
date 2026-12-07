// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { renderMarkdownSync } from '../../src/md/render'

interface LineCarrier {
  tag: string
  line: string
  end: string
}

function lineCarriers(html: string): LineCarrier[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return Array.from(doc.querySelectorAll('[data-line]')).map((element) => ({
    tag: element.tagName.toLowerCase(),
    line: element.getAttribute('data-line') ?? '',
    end: element.getAttribute('data-line-end') ?? '',
  }))
}

const source = [
  '# Heading', // 1
  '', // 2
  'Paragraph text.', // 3
  '', // 4
  '- item one', // 5
  '- item two', // 6
  '', // 7
  '| a | b |', // 8
  '| --- | --- |', // 9
  '| 1 | 2 |', // 10
  '', // 11
  '```ts', // 12
  'const x = 1', // 13
  '```', // 14
  '', // 15
  '---', // 16
  '', // 17
  '$$', // 18
  'a^2 + b^2', // 19
  '$$', // 20
].join('\n')

describe('markdown line numbers', () => {
  it('attaches data-line and data-line-end to block elements', () => {
    const carriers = lineCarriers(renderMarkdownSync(source))

    expect(carriers).toEqual(
      expect.arrayContaining([
        { tag: 'h1', line: '1', end: '1' },
        { tag: 'p', line: '3', end: '3' },
        { tag: 'ul', line: '5', end: '7' },
        { tag: 'table', line: '8', end: '10' },
        { tag: 'pre', line: '12', end: '14' },
        { tag: 'hr', line: '16', end: '16' },
        { tag: 'div', line: '18', end: '20' },
      ]),
    )
  })

  it('never emits empty or non-numeric line bounds', () => {
    const carriers = lineCarriers(renderMarkdownSync(source))
    expect(carriers.length).toBeGreaterThan(0)
    for (const carrier of carriers) {
      expect(carrier.line).toMatch(/^\d+$/)
      expect(carrier.end).toMatch(/^\d+$/)
      expect(Number(carrier.line)).toBeLessThanOrEqual(Number(carrier.end))
    }
  })

  it('renders KaTeX inside the math block', () => {
    const html = renderMarkdownSync(source)
    expect(html).toContain('class="adr-math"')
    expect(html).toContain('katex')
  })
})
