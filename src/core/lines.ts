import type { Anchor } from './types'

export const CONTEXT_CODE_POINTS = 64

/** Strips a leading BOM and normalizes CRLF/CR to LF. */
export function normalizeSource(source: string): string {
  const withoutBom = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source
  return withoutBom.replace(/\r\n?/g, '\n')
}

export function splitSourceLines(source: string): string[] {
  return normalizeSource(source).split('\n')
}

export function isValidLineRange(
  lines: readonly string[],
  start: number,
  end: number,
): boolean {
  return (
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    start >= 1 &&
    end >= start &&
    end <= lines.length
  )
}

function lineStartOffset(lines: readonly string[], line: number): number {
  let offset = 0
  for (let index = 0; index < line - 1; index += 1) {
    offset += lines[index]!.length + 1
  }
  return offset
}

function lineEndOffset(lines: readonly string[], line: number): number {
  return lineStartOffset(lines, line) + (lines[line - 1]?.length ?? 0)
}

function takeLastCodePoints(text: string, count: number): string {
  return Array.from(text).slice(-count).join('')
}

function takeFirstCodePoints(text: string, count: number): string {
  return Array.from(text).slice(0, count).join('')
}

/** Returns the exact source text of an inclusive 1-based line range. */
export function sliceSourceLines(source: string, start: number, end: number): string {
  const lines = splitSourceLines(source)
  if (!isValidLineRange(lines, start, end)) return ''
  return lines.slice(start - 1, end).join('\n')
}

export interface SourceContext {
  prefix: string
  suffix: string
}

/** Extracts up to `max` code points immediately before and after a line range. */
export function extractContext(
  source: string,
  start: number,
  end: number,
  max = CONTEXT_CODE_POINTS,
): SourceContext {
  const normalized = normalizeSource(source)
  const lines = normalized.split('\n')
  if (!isValidLineRange(lines, start, end)) return { prefix: '', suffix: '' }

  const startOffset = lineStartOffset(lines, start)
  const endOffset = lineEndOffset(lines, end)
  const prefix = takeLastCodePoints(
    normalized.slice(Math.max(0, startOffset - max * 2), startOffset),
    max,
  )
  const suffix = takeFirstCodePoints(
    normalized.slice(endOffset, endOffset + max * 2),
    max,
  )
  return { prefix, suffix }
}

/** Builds an anchor whose quote is the verbatim, full-line source text. */
export function createAnchor(
  source: string,
  start: number,
  end: number,
): Anchor | null {
  const normalized = normalizeSource(source)
  const lines = normalized.split('\n')
  if (!isValidLineRange(lines, start, end)) return null

  const quote = lines.slice(start - 1, end).join('\n')
  const { prefix, suffix } = extractContext(normalized, start, end)
  return { lines: [start, end], quote, prefix, suffix }
}
