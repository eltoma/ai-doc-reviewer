import type { Annotation } from './types'

export interface ReviewOptions {
  contentHash: string
  targetPath?: string
  annotations: Annotation[]
  generator: string
}

export const AI_INSTRUCTIONS = [
  '## 消费约定',
  '',
  '1. 先读取 frontmatter 的 contentHash，判断这是哪一版文档。',
  '2. 对每条批注，先在原文 lines 区间内逐字校验 quote；匹配则按 lines 定位。',
  '3. 不匹配时在原文中搜索 quote，用 prefix/suffix 消歧；仍无法唯一定位则报 orphan（批注 ID + 原因），不得猜测。',
  '4. 按 type 处理：fix 必改；question 回答/说明；suggestion 可采纳（replacement 为建议文本）；highlight 标记，无需修改。',
  '5. 同一行可能有多条批注；用 selectedText 与 comment 辅助区分，但定位以 quote 为准。',
  '6. quote 与 contentHash 基于规范化原文：UTF-8 解码、去除 BOM、CRLF/CR 统一为 LF；校验前先做同样处理。',
].join('\n')

const PLAIN_YAML = /^[\p{L}\p{N}._/][\p{L}\p{N}._@/-]*$/u
const YAML_RESERVED =
  /^(?:true|false|yes|no|on|off|null|~|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)$/i

function yamlScalar(value: string): string {
  if (PLAIN_YAML.test(value) && !YAML_RESERVED.test(value)) return value
  return JSON.stringify(value)
}

/** Sorts by document order, keeping creation order for annotations on the same lines. */
function sortAnnotations(annotations: Annotation[]): Annotation[] {
  return annotations
    .map((annotation, index) => ({ annotation, index }))
    .sort(
      (left, right) =>
        left.annotation.lines[0] - right.annotation.lines[0] ||
        left.annotation.lines[1] - right.annotation.lines[1] ||
        left.index - right.index,
    )
    .map((entry) => entry.annotation)
}

function toExportAnnotation(annotation: Annotation, index: number): Annotation {
  const record: Annotation = {
    id: `R${index + 1}`,
    type: annotation.type,
    lines: annotation.lines,
    quote: annotation.quote,
    prefix: annotation.prefix,
    suffix: annotation.suffix,
    selectedText: annotation.selectedText,
    comment: annotation.comment,
  }
  if (annotation.type === 'suggestion' && annotation.replacement !== undefined) {
    record.replacement = annotation.replacement
  }
  return record
}

export function generateReviewMd(options: ReviewOptions): string {
  const sorted = sortAnnotations(options.annotations)
  const records = sorted.map(toExportAnnotation)

  const frontmatter = [
    '---',
    'schema: review/v1',
    `contentHash: ${options.contentHash}`,
    ...(options.targetPath !== undefined
      ? ['target:', `  path: ${yamlScalar(options.targetPath)}`]
      : []),
    `generator: ${yamlScalar(options.generator)}`,
    '---',
  ].join('\n')

  const blocks = records.map((record) => {
    const heading = `## ${record.id} · ${record.type} · lines ${record.lines[0]}–${record.lines[1]}`
    const json = JSON.stringify(record, null, 2)
    return `${heading}\n\n\`\`\`review\n${json}\n\`\`\``
  })

  const parts = [frontmatter, '', AI_INSTRUCTIONS]
  if (blocks.length > 0) parts.push('', blocks.join('\n\n'))
  return `${parts.join('\n')}\n`
}
