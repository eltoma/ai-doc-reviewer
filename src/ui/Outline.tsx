import { scrollBehavior } from './scroll'

export interface Heading {
  level: number
  text: string
  line: number
}

export function extractHeadings(source: string): Heading[] {
  const headings: Heading[] = []
  let inFence = false
  source
    .split(/\r\n|\r|\n/)
    .forEach((line, index) => {
      if (/^\s*```/.test(line)) {
        inFence = !inFence
        return
      }
      if (inFence) return
      const match = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/)
      if (match) {
        headings.push({
          level: match[1]!.length,
          text: match[2]!,
          line: index + 1,
        })
      }
    })
  return headings
}

export function Outline({
  source,
  onNavigate,
}: {
  source: string
  onNavigate?: (() => void) | undefined
}) {
  const headings = extractHeadings(source)
  if (headings.length === 0) return null

  return (
    <nav className="outline" aria-label="大纲">
      <div className="outline__title">大纲</div>
      <ul>
        {headings.map((heading) => (
          <li key={`${heading.line}-${heading.text}`}>
            <button
              type="button"
              className="outline__item"
              style={{ paddingLeft: 8 + (heading.level - 1) * 12 }}
              onClick={() => {
                const target = document.querySelector<HTMLElement>(
                  `[data-line="${heading.line}"]`,
                )
                target?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })
                onNavigate?.()
              }}
            >
              {heading.text}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
