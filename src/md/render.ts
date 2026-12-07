import MarkdownIt from 'markdown-it'
import type { MarkdownIt as MarkdownItInstance } from 'markdown-it'
import type { Highlighter } from 'shiki'
import { lineNumbersPlugin } from './lineNumbers'
import { mathBlockPlugin } from './math'
import { getHighlighter, highlightCode } from './shiki'

export function createMarkdownRenderer(highlighter?: Highlighter): MarkdownItInstance {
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
    if (lang) token.attrSet('data-lang', lang)
    const attrs = self.renderAttrs(token)

    if (highlighter && lang) {
      const highlighted = highlightCode(highlighter, token.content, lang)
      if (highlighted) return highlighted.replace(/^<pre\b/, `<pre${attrs}`)
    }

    const langClass = lang ? ` class="language-${md.utils.escapeHtml(lang)}"` : ''
    return `<pre${attrs}><code${langClass}>${md.utils.escapeHtml(token.content)}</code></pre>\n`
  }

  md.renderer.rules.code_block = (tokens, idx, _options, _env, self) => {
    const token = tokens[idx]!
    return `<pre${self.renderAttrs(token)}><code>${md.utils.escapeHtml(token.content)}</code></pre>\n`
  }

  // Remote document images are out of scope (ADR-0013). Do not emit an <img>,
  // otherwise the browser starts fetching before post-processing can react.
  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const token = tokens[idx]!
    const src = String(token.attrGet('src') ?? '')
    if (/^(?:https?:)?\/\//i.test(src)) {
      return `<span class="adr-image-missing">[远程图片已跳过：${md.utils.escapeHtml(src)}]</span>`
    }
    token.attrSet(
      'alt',
      self.renderInlineAsText(token.children ?? [], options, env),
    )
    return self.renderToken(tokens, idx, options)
  }

  return md
}

let syncRenderer: MarkdownItInstance | undefined

/** Synchronous rendering without syntax highlighting (tests, fallback). */
export function renderMarkdownSync(source: string): string {
  syncRenderer ??= createMarkdownRenderer()
  return syncRenderer.render(source)
}

let shikiRenderer: MarkdownItInstance | undefined

/** Async rendering with Shiki; falls back to plain rendering on failure. */
export async function renderMarkdown(source: string): Promise<string> {
  try {
    const highlighter = await getHighlighter()
    shikiRenderer ??= createMarkdownRenderer(highlighter)
    return shikiRenderer.render(source)
  } catch {
    return renderMarkdownSync(source)
  }
}
