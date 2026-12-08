import { createHighlighter, type Highlighter } from 'shiki'

const THEME = 'github-dark'
const LANGS = [
  'javascript',
  'typescript',
  'tsx',
  'jsx',
  'json',
  'bash',
  'shell',
  'markdown',
  'html',
  'css',
  'yaml',
  'python',
  'go',
  'rust',
  'sql',
  'diff',
] as const

let highlighterPromise: Promise<Highlighter> | undefined

export function getHighlighter(): Promise<Highlighter> {
  highlighterPromise ??= createHighlighter({
    themes: [THEME],
    langs: [...LANGS],
  })
  return highlighterPromise
}

/** Returns highlighted HTML, or null when the language is unknown. */
export function highlightCode(
  highlighter: Highlighter,
  code: string,
  lang: string,
): string | null {
  try {
    const loaded = highlighter.getLoadedLanguages()
    if (!loaded.includes(lang)) return null
    // Shiki writes its theme background inline; align it with the ink chrome.
    return highlighter
      .codeToHtml(code, { lang, theme: THEME })
      .replaceAll('#24292e', '#101b18')
  } catch {
    return null
  }
}
