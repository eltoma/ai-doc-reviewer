import { describe, expect, it } from 'vitest'
import { generateReviewMd } from '../../src/core/export'
import { contentHashOf } from '../../src/core/hash'
import { createAnchor } from '../../src/core/lines'
import { locate } from '../../src/core/locator'
import type { Annotation } from '../../src/core/types'

const preamble = Array.from(
  { length: 8 },
  (_, index) => `Preamble line ${index} with enough text to keep context stable.`,
).join('\n')

const source = `${preamble}\n\nTarget paragraph.\n\nTail paragraph.`

function annotate(sourceText: string, start: number, end: number, id: string): Annotation {
  const anchor = createAnchor(sourceText, start, end)
  if (!anchor) throw new Error(`invalid anchor for ${id}`)
  return {
    id,
    type: 'fix',
    ...anchor,
    selectedText: '',
    comment: `comment for ${id}`,
  }
}

function reviewRecords(markdown: string): Annotation[] {
  return [...markdown.matchAll(/```review\n([\s\S]*?)\n```/g)].map(
    (match) => JSON.parse(match[1]!) as Annotation,
  )
}

async function exportRecords(sourceText: string, annotations: Annotation[]): Promise<Annotation[]> {
  const markdown = generateReviewMd({
    contentHash: await contentHashOf(sourceText),
    generator: 'ai-doc-reviewer@test',
    annotations,
  })
  return reviewRecords(markdown)
}

describe('contract acceptance', () => {
  it('round-trips annotations through REVIEW.md and locates them unchanged', async () => {
    const annotations = [
      annotate(source, 10, 10, 'target'),
      annotate(source, 12, 12, 'tail'),
    ]
    const records = await exportRecords(source, annotations)

    expect(records.map((record) => record.id)).toEqual(['R1', 'R2'])
    for (const record of records) {
      expect(locate(source, record)).toEqual({ status: 'exact', lines: record.lines })
    }
  })

  it('locates shifted annotations after an unrelated top-of-file insertion', async () => {
    const annotations = [
      annotate(source, 10, 10, 'target'),
      annotate(source, 12, 12, 'tail'),
    ]
    const records = await exportRecords(source, annotations)
    const modified = `Inserted at top.\n\n${source}`

    for (const record of records) {
      const result = locate(modified, record)
      expect(result.status).toBe('located')
      if (result.status === 'located') {
        expect(result.lines).toEqual([record.lines[0] + 2, record.lines[1] + 2])
      }
    }
  })

  it('reports orphan instead of guessing when a target is deleted', async () => {
    const annotations = [annotate(source, 10, 10, 'target')]
    const records = await exportRecords(source, annotations)
    const modified = source.replace('Target paragraph.\n', '')

    expect(locate(modified, records[0]!)).toEqual({
      status: 'orphan',
      reason: 'not-found',
    })
  })

  it('changes contentHash when the document changes', async () => {
    const before = await contentHashOf(source)
    const after = await contentHashOf(`${source}\nappended`)
    expect(before).not.toBe(after)
  })
})
