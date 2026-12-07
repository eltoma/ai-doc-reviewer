import { renderToString } from '@plantuml/core'

declare global {
  interface Window {
    __plantumlSvg?: string
    __plantumlError?: string
  }
}

const lines = [
  '@startuml',
  '!pragma svginteractive true',
  'Alice -> Bob: hello',
  'Bob -> Alice: hi',
  '@enduml',
]

try {
  const svg = await new Promise<string>((resolve, reject) => {
    renderToString(lines, resolve, reject)
  })
  window.__plantumlSvg = svg
  const out = document.getElementById('out')
  if (out) out.innerHTML = svg
} catch (error) {
  window.__plantumlError = error instanceof Error ? error.message : String(error)
}
