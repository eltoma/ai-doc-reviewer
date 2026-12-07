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
