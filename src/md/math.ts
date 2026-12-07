import katex from 'katex'
import type { MarkdownIt } from 'markdown-it'

function renderMath(token: { content: string }): string {
  return katex.renderToString(token.content, {
    displayMode: true,
    throwOnError: false,
  })
}

export function mathBlockPlugin(md: MarkdownIt): void {
  md.block.ruler.before(
    'fence',
    'math_block',
    (state, startLine, endLine, silent) => {
      const start = state.bMarks[startLine]! + state.tShift[startLine]!
      const max = state.eMarks[startLine]!
      const firstLine = state.src.slice(start, max)
      if (!firstLine.startsWith('$$')) return false
      if (silent) return true

      const firstContent = firstLine.slice(2)
      let nextLine = startLine + 1
      let content: string

      const inlineClose = firstContent.indexOf('$$')
      if (inlineClose >= 0) {
        content = firstContent.slice(0, inlineClose)
      } else {
        const parts: string[] = []
        if (firstContent.trim()) parts.push(firstContent)
        let closed = false
        for (; nextLine < endLine; nextLine += 1) {
          const lineStart = state.bMarks[nextLine]! + state.tShift[nextLine]!
          const lineEnd = state.eMarks[nextLine]!
          const line = state.src.slice(lineStart, lineEnd)
          const close = line.indexOf('$$')
          if (close >= 0) {
            const before = line.slice(0, close)
            if (before.trim()) parts.push(before)
            closed = true
            nextLine += 1
            break
          }
          parts.push(line)
        }
        if (!closed) return false
        content = parts.join('\n')
      }

      const token = state.push('math_block', 'math', 0)
      token.block = true
      token.content = content.trim()
      token.map = [startLine, nextLine]
      state.line = nextLine
      return true
    },
  )

  md.renderer.rules.math_block = (tokens, idx, _options, _env, self) => {
    const token = tokens[idx]!
    return `<div class="adr-math"${self.renderAttrs(token)}>${renderMath(token)}</div>\n`
  }
}
