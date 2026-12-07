import { describe, expect, it } from 'vitest'
import { AI_INSTRUCTIONS, generateReviewMd } from '../../src/core/export'
import type { Annotation, AnnotationType } from '../../src/core/types'

function makeAnnotation(
  overrides: Partial<Annotation> & Pick<Annotation, 'id' | 'lines'>,
): Annotation {
  const base: Annotation = {
    id: overrides.id,
    type: (overrides.type ?? 'fix') as AnnotationType,
    lines: overrides.lines,
    quote: overrides.quote ?? 'quote',
    prefix: overrides.prefix ?? '',
    suffix: overrides.suffix ?? '',
    selectedText: overrides.selectedText ?? '',
    comment: overrides.comment ?? '',
  }
  return overrides.replacement !== undefined
    ? { ...base, replacement: overrides.replacement }
    : base
}

function reviewRecords(markdown: string): Annotation[] {
  return [...markdown.matchAll(/```review\n([\s\S]*?)\n```/g)].map(
    (match) => JSON.parse(match[1]!) as Annotation,
  )
}

describe('generateReviewMd', () => {
  it('sorts by document order, renumbers, and writes frontmatter', () => {
    const markdown = generateReviewMd({
      contentHash: 'abc123',
      targetPath: 'docs/example.md',
      generator: 'ai-doc-reviewer@0.1.0',
      annotations: [
        makeAnnotation({ id: 'later', lines: [10, 10], quote: 'ten' }),
        makeAnnotation({ id: 'earlier', lines: [2, 3], quote: 'two\nthree' }),
      ],
    })

    expect(markdown).toContain('schema: review/v1')
    expect(markdown).toContain('contentHash: abc123')
    expect(markdown).toContain('target:\n  path: docs/example.md')
    expect(markdown).toContain('generator: ai-doc-reviewer@0.1.0')
    expect(markdown).toContain('## R1 · fix · lines 2–3')
    expect(markdown).toContain('## R2 · fix · lines 10–10')

    const records = reviewRecords(markdown)
    expect(records.map((record) => record.id)).toEqual(['R1', 'R2'])
    expect(records[0]!.lines).toEqual([2, 3])
    expect(records[1]!.lines).toEqual([10, 10])
  })

  it('quotes paths that YAML cannot take literally', () => {
    const markdown = generateReviewMd({
      contentHash: 'abc',
      targetPath: 'docs/my doc.md',
      generator: 'ai-doc-reviewer@0.1.0',
      annotations: [],
    })
    expect(markdown).toContain('path: "docs/my doc.md"')
  })

  it('quotes YAML-reserved scalars such as @, booleans and numbers', () => {
    for (const targetPath of ['@at.md', 'true', 'null', '123', '-leading.md', '~']) {
      const markdown = generateReviewMd({
        contentHash: 'abc',
        targetPath,
        generator: 'ai-doc-reviewer@0.1.0',
        annotations: [],
      })
      expect(markdown).toContain(`path: ${JSON.stringify(targetPath)}`)
    }
  })

  it('keeps creation order for annotations on the same lines', () => {
    const markdown = generateReviewMd({
      contentHash: 'abc',
      generator: 'ai-doc-reviewer@0.1.0',
      annotations: [
        makeAnnotation({ id: 'z-first', lines: [4, 4], comment: 'first' }),
        makeAnnotation({ id: 'a-second', lines: [4, 4], comment: 'second' }),
      ],
    })
    const records = reviewRecords(markdown)
    expect(records.map((record) => record.comment)).toEqual(['first', 'second'])
    expect(records.map((record) => record.id)).toEqual(['R1', 'R2'])
  })

  it('supports a zero-annotation review', () => {
    const markdown = generateReviewMd({
      contentHash: 'abc',
      generator: 'ai-doc-reviewer@0.1.0',
      annotations: [],
    })
    expect(markdown).toContain(AI_INSTRUCTIONS.split('\n')[0]!)
    expect(markdown).toContain('contentHash: abc')
    expect(markdown).not.toContain('## R1')
    expect(reviewRecords(markdown)).toEqual([])
  })

  it('includes replacement only for suggestion annotations', () => {
    const markdown = generateReviewMd({
      contentHash: 'abc',
      generator: 'ai-doc-reviewer@0.1.0',
      annotations: [
        makeAnnotation({ id: 'a', lines: [1, 1], type: 'fix', replacement: 'nope' }),
        makeAnnotation({ id: 'b', lines: [2, 2], type: 'suggestion', replacement: 'yes' }),
      ],
    })
    const [fix, suggestion] = reviewRecords(markdown)
    expect(fix!.replacement).toBeUndefined()
    expect(suggestion!.replacement).toBe('yes')
  })

  it('embeds the consumer protocol', () => {
    const markdown = generateReviewMd({
      contentHash: 'abc',
      generator: 'ai-doc-reviewer@0.1.0',
      annotations: [],
    })
    expect(markdown).toContain('## 消费约定')
    expect(markdown).toContain('orphan')
    expect(markdown).toContain('不得猜测')
  })
})
