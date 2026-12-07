import { describe, expect, it } from 'vitest'
import {
  createAnchor,
  extractContext,
  normalizeSource,
  sliceSourceLines,
} from '../../src/core/lines'

const source = 'line one\nline two\nline three\nline four'

describe('normalizeSource', () => {
  it('strips a leading BOM and normalizes CRLF/CR', () => {
    expect(normalizeSource('﻿a\r\nb\rc')).toBe('a\nb\nc')
  })
})

describe('sliceSourceLines', () => {
  it('returns an inclusive 1-based line range', () => {
    expect(sliceSourceLines(source, 2, 3)).toBe('line two\nline three')
  })

  it('returns empty for invalid ranges', () => {
    expect(sliceSourceLines(source, 0, 1)).toBe('')
    expect(sliceSourceLines(source, 3, 2)).toBe('')
    expect(sliceSourceLines(source, 1, 99)).toBe('')
  })
})

describe('createAnchor', () => {
  it('keeps prefix + quote + suffix contiguous in the source', () => {
    const anchor = createAnchor(source, 2, 3)
    if (!anchor) throw new Error('expected anchor')
    expect(anchor.quote).toBe('line two\nline three')
    expect(source.indexOf(anchor.prefix + anchor.quote + anchor.suffix)).toBeGreaterThanOrEqual(0)
  })

  it('returns null for invalid ranges', () => {
    expect(createAnchor(source, 0, 1)).toBeNull()
    expect(createAnchor(source, 4, 2)).toBeNull()
  })
})

function hasLoneSurrogate(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1)
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true
      index += 1
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true
    }
  }
  return false
}

describe('extractContext', () => {
  it('caps context at 64 code points without splitting emoji', () => {
    const padding = '😀'.repeat(100)
    const text = `${padding}\ntarget\n${padding}`
    const context = extractContext(text, 2, 2)

    expect(Array.from(context.prefix)).toHaveLength(64)
    expect(Array.from(context.suffix)).toHaveLength(64)
    expect(hasLoneSurrogate(context.prefix)).toBe(false)
    expect(hasLoneSurrogate(context.suffix)).toBe(false)
    expect(context.prefix.endsWith('\n')).toBe(true)
    expect(context.suffix.startsWith('\n')).toBe(true)
  })

  it('returns empty context for invalid ranges', () => {
    expect(extractContext('a\nb', 0, 1)).toEqual({ prefix: '', suffix: '' })
  })
})
