import type { Annotation, AnnotationType } from './types'

const DRAFT_VERSION = 1
const TYPES: AnnotationType[] = ['fix', 'question', 'suggestion', 'highlight']

export function draftKey(contentHash: string): string {
  return `adr:draft:${contentHash.slice(0, 12)}`
}

export function serializeDraft(annotations: Annotation[]): string {
  return JSON.stringify({ version: DRAFT_VERSION, annotations })
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isAnnotationType(value: unknown): value is AnnotationType {
  return typeof value === 'string' && TYPES.includes(value as AnnotationType)
}

function isLineRange(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    Number.isInteger(value[0]) &&
    Number.isInteger(value[1]) &&
    value[0] >= 1 &&
    value[1] >= value[0]
  )
}

function toAnnotation(value: unknown): Annotation | null {
  if (!value || typeof value !== 'object') return null
  const item = value as Record<string, unknown>
  if (
    !isString(item.id) ||
    !isAnnotationType(item.type) ||
    !isLineRange(item.lines) ||
    !isString(item.quote) ||
    !isString(item.prefix) ||
    !isString(item.suffix) ||
    !isString(item.selectedText) ||
    !isString(item.comment) ||
    (item.replacement !== undefined && !isString(item.replacement))
  ) {
    return null
  }

  const annotation: Annotation = {
    id: item.id,
    type: item.type,
    lines: item.lines,
    quote: item.quote,
    prefix: item.prefix,
    suffix: item.suffix,
    selectedText: item.selectedText,
    comment: item.comment,
  }
  if (item.replacement !== undefined) annotation.replacement = item.replacement
  return annotation
}

/** Parses a stored draft, discarding malformed entries without throwing. */
export function parseDraft(raw: string | null): Annotation[] {
  if (!raw) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!parsed || typeof parsed !== 'object') return []
  const data = parsed as { version?: unknown; annotations?: unknown }
  if (data.version !== DRAFT_VERSION || !Array.isArray(data.annotations)) return []

  const result: Annotation[] = []
  for (const entry of data.annotations) {
    const annotation = toAnnotation(entry)
    if (annotation) result.push(annotation)
  }
  return result
}

export function shouldClearDraft(annotations: Annotation[]): boolean {
  return annotations.length === 0
}
