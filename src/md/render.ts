import MarkdownIt from 'markdown-it'
import type { MarkdownIt as MarkdownItInstance } from 'markdown-it'
import { lineNumbersPlugin } from './lineNumbers'
import { mathBlockPlugin } from './math'

export function createMarkdownRenderer(): MarkdownItInstance {
  const md = new MarkdownIt({
    html: false,
    linkify: true,
    typographer: false,
  })

  lineNumbersPlugin(md)
  mathBlockPlugin(md)

  // Custom renderers must carry the token attrs, including data-line.
  md.renderer.rules.fence = (tokens, idx, _options, _env, self) => {
    const token = tokens[idx]!
    const info = token.info.trim()
    const lang = info.split(/\s+/)[0] ?? ''
    const langClass = lang ? ` class="language-${md.utils.escapeHtml(lang)}"` : ''
    return `<pre${self.renderAttrs(token)}><code${langClass}>${md.utils.escapeHtml(token.content)}</code></pre>\n`
  }

  md.renderer.rules.code_block = (tokens, idx, _options, _env, self) => {
    const token = tokens[idx]!
    return `<pre${self.renderAttrs(token)}><code>${md.utils.escapeHtml(token.content)}</code></pre>\n`
  }

  return md
}

let defaultRenderer: MarkdownItInstance | undefined

export function renderMarkdown(source: string): string {
  defaultRenderer ??= createMarkdownRenderer()
  return defaultRenderer.render(source)
}
