import { normalizeSource } from './lines'
import type { Anchor } from './types'

export type LocateResult =
  | { status: 'exact'; lines: [number, number] }
  | { status: 'located'; lines: [number, number]; offset: number }
  | { status: 'orphan'; reason: 'invalid-lines' | 'not-found' | 'ambiguous' }

function splitLines(source: string): string[] {
  return source.split('\n')
}

function isValidRange(source: string, [start, end]: [number, number]): boolean {
  const lines = splitLines(source)
  return (
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    start >= 1 &&
    end >= start &&
    end <= lines.length
  )
}

function sliceLines(source: string, [start, end]: [number, number]): string {
  return splitLines(source).slice(start - 1, end).join('\n')
}

function lineAtOffset(source: string, offset: number): number {
  let line = 1
  for (let index = 0; index < offset; index += 1) {
    if (source.charCodeAt(index) === 10) line += 1
  }
  return line
}

/**
 * Reference consumer protocol:
 * 1. verify quote at the recorded lines;
 * 2. otherwise search quote and disambiguate with prefix/suffix;
 * 3. report orphan when missing or ambiguous. Never guess.
 */
export function locate(
  source: string,
  annotation: Pick<Anchor, 'lines' | 'quote' | 'prefix' | 'suffix'>,
): LocateResult {
  const normalized = normalizeSource(source)
  if (!isValidRange(normalized, annotation.lines)) {
    return { status: 'orphan', reason: 'invalid-lines' }
  }

  if (annotation.quote.length === 0) {
    return sliceLines(normalized, annotation.lines) === ''
      ? { status: 'exact', lines: annotation.lines }
      : { status: 'orphan', reason: 'not-found' }
  }

  if (sliceLines(normalized, annotation.lines) === annotation.quote) {
    return { status: 'exact', lines: annotation.lines }
  }

  const hits: number[] = []
  let index = normalized.indexOf(annotation.quote)
  while (index >= 0) {
    const before = normalized.slice(
      Math.max(0, index - annotation.prefix.length),
      index,
    )
    const afterStart = index + annotation.quote.length
    const after = normalized.slice(afterStart, afterStart + annotation.suffix.length)
    if (before === annotation.prefix && after === annotation.suffix) hits.push(index)
    index = normalized.indexOf(annotation.quote, index + 1)
  }

  if (hits.length === 0) return { status: 'orphan', reason: 'not-found' }
  if (hits.length > 1) return { status: 'orphan', reason: 'ambiguous' }

  const offset = hits[0]!
  const startLine = lineAtOffset(normalized, offset)
  const newlineCount = annotation.quote.match(/\n/g)?.length ?? 0
  return { status: 'located', lines: [startLine, startLine + newlineCount], offset }
}
