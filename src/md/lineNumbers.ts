import type { MarkdownIt, Token } from 'markdown-it'

export const LINE_ATTR = 'data-line'
export const LINE_END_ATTR = 'data-line-end'

function carriesLines(token: Token): boolean {
  if (!token.map) return false
  if (token.nesting === 1) return true
  return (
    token.type === 'fence' ||
    token.type === 'code_block' ||
    token.type === 'hr' ||
    token.type === 'math_block'
  )
}

/**
 * Attaches 1-based, closed-interval source line numbers to block tokens.
 * Renderers that bypass `renderAttrs` must carry these attrs themselves.
 */
export function lineNumbersPlugin(md: MarkdownIt): void {
  md.core.ruler.push('adr_line_numbers', (state) => {
    for (const token of state.tokens) {
      if (!carriesLines(token)) continue
      const [start, end] = token.map as [number, number]
      token.attrSet(LINE_ATTR, String(start + 1))
      token.attrSet(LINE_END_ATTR, String(end))
    }
  })
}
