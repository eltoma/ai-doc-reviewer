import mermaid from 'mermaid'
import { annotateMermaidSvg, parseFlowchartSource } from '../src/md/mermaidMap'

declare global {
  interface Window {
    __mermaidSvg?: string
    __mermaidError?: string
    __mermaidMapped?: number
  }
}

mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' })

const source = [
  'flowchart TD',
  '  A[Start] --> B{Is it?}',
  '  B -->|yes| C[OK]',
  '  B -->|no| D[End]',
].join('\n')

try {
  const { svg } = await mermaid.render('mermaid-spike', source)
  const out = document.getElementById('out')
  if (!out) throw new Error('missing #out')
  out.innerHTML = svg
  const svgElement = out.querySelector('svg')
  if (!(svgElement instanceof SVGSVGElement)) throw new Error('missing svg')
  window.__mermaidMapped = annotateMermaidSvg(
    svgElement,
    parseFlowchartSource(source),
    0,
  )
  window.__mermaidSvg = out.innerHTML
} catch (error) {
  window.__mermaidError = error instanceof Error ? error.message : String(error)
}
