import type { AnnotationType } from '../core/types'

export const TYPE_ORDER: AnnotationType[] = [
  'fix',
  'question',
  'suggestion',
  'highlight',
]

export const TYPE_LABELS: Record<AnnotationType, string> = {
  fix: '必改',
  question: '疑问',
  suggestion: '建议',
  highlight: '标记',
}
