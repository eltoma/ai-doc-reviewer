import { describe, expect, it } from 'vitest'
import {
  draftKey,
  parseDraft,
  serializeDraft,
  shouldClearDraft,
} from '../../src/core/draft'
import type { Annotation } from '../../src/core/types'

const annotation: Annotation = {
  id: 'local-1',
  type: 'fix',
  lines: [2, 3],
  quote: 'two\nthree',
  prefix: 'one\n',
  suffix: '\nfour',
  selectedText: 'two',
  comment: '请修改',
}

describe('draftKey', () => {
  it('uses the first 12 characters of contentHash', () => {
    expect(draftKey('abcdef1234567890')).toBe('adr:draft:abcdef123456')
  })
})

describe('serializeDraft / parseDraft', () => {
  it('round-trips annotations', () => {
    expect(parseDraft(serializeDraft([annotation]))).toEqual([annotation])
  })

  it('returns an empty list for malformed or wrong-version payloads', () => {
    expect(parseDraft(null)).toEqual([])
    expect(parseDraft('not json')).toEqual([])
    expect(parseDraft(JSON.stringify({ version: 99, annotations: [annotation] }))).toEqual([])
    expect(parseDraft(JSON.stringify([annotation]))).toEqual([])
  })

  it('drops malformed entries without throwing', () => {
    const raw = JSON.stringify({
      version: 1,
      annotations: [
        annotation,
        { id: 'broken' },
        { ...annotation, id: 'bad-type', type: 'deleted' },
        { ...annotation, id: 'bad-lines', lines: [3, 2] },
      ],
    })
    expect(parseDraft(raw)).toEqual([annotation])
  })

  it('keeps a valid optional replacement', () => {
    const withReplacement: Annotation = {
      ...annotation,
      type: 'suggestion',
      replacement: '建议文本',
    }
    expect(parseDraft(serializeDraft([withReplacement]))).toEqual([withReplacement])
  })
})

describe('shouldClearDraft', () => {
  it('clears only when there are no annotations', () => {
    expect(shouldClearDraft([])).toBe(true)
    expect(shouldClearDraft([annotation])).toBe(false)
  })
})
