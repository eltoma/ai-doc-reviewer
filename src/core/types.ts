export type AnnotationType = 'fix' | 'question' | 'suggestion' | 'highlight'

export type LineRange = [number, number]

export interface Anchor {
  lines: LineRange
  quote: string
  prefix: string
  suffix: string
}

export interface Annotation extends Anchor {
  id: string
  type: AnnotationType
  selectedText: string
  comment: string
  replacement?: string
}

/**
 * The UI requires a non-empty comment for fix/question/suggestion; highlight
 * may be used as a bare marker.
 */
export function isAnnotationComplete(
  annotation: Pick<Annotation, 'type' | 'comment'>,
): boolean {
  return annotation.type === 'highlight' || annotation.comment.trim().length > 0
}
