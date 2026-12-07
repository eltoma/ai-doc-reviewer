import { describe, expect, it } from 'vitest'
import { extractHeadings } from '../../src/ui/Outline'
import { relativeToRoot } from '../../src/ui/bridge'

describe('extractHeadings', () => {
  it('ignores headings inside fenced code blocks', () => {
    const source = ['# A', '', '```md', '# not a heading', '```', '', '## B'].join('\n')
    expect(extractHeadings(source)).toEqual([
      { level: 1, text: 'A', line: 1 },
      { level: 2, text: 'B', line: 7 },
    ])
  })
})

describe('relativeToRoot', () => {
  it('returns a path relative to the directory root', () => {
    expect(relativeToRoot('/root', '/root/a/b.md')).toBe('a/b.md')
  })

  it('falls back to the basename outside the root', () => {
    expect(relativeToRoot('/root', '/other/b.md')).toBe('b.md')
  })
})
