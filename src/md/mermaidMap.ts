export interface FlowchartEdge {
  from: string
  to: string
  line: number
}

export interface FlowchartSourceMap {
  nodes: Map<string, number>
  edges: FlowchartEdge[]
}

const KEYWORDS = new Set([
  'flowchart',
  'graph',
  'subgraph',
  'end',
  'direction',
  'style',
  'classDef',
  'class',
  'click',
  'linkStyle',
])

function firstIdentifier(part: string): string | undefined {
  const text = part.trim()
  if (!text) return undefined
  const match = text.match(/^([^\s[\]{}()>|]+)/)
  if (!match) return undefined
  const id = match[1]!.split(':::')[0]!
  if (!id || KEYWORDS.has(id)) return undefined
  return id
}

/**
 * Builds a line map for a Mermaid flowchart. Lines are 1-based and relative
 * to the diagram source (the fence content), not the whole document.
 */
export function parseFlowchartSource(source: string): FlowchartSourceMap {
  const nodes = new Map<string, number>()
  const edges: FlowchartEdge[] = []
  const lines = source.split(/\r\n|\r|\n/)

  lines.forEach((line, index) => {
    const lineNo = index + 1
    const withoutLabels = line.replace(/\|[^|]*\|/g, ' ')
    const parts = withoutLabels.split(/\s*(?:-->|---|-.->|==>)\s*/)
    const ids = parts.map(firstIdentifier)

    for (const id of ids) {
      if (id && !nodes.has(id)) nodes.set(id, lineNo)
    }

    for (let i = 1; i < ids.length; i += 1) {
      const from = ids[i - 1]
      const to = ids[i]
      if (from && to) edges.push({ from, to, line: lineNo })
    }
  })

  return { nodes, edges }
}

const SVG_NODE_ID = /flowchart-(.+)-(\d+)$/

function extractNodeId(svgId: string): string | undefined {
  return svgId.match(SVG_NODE_ID)?.[1]
}

function setLine(element: Element, line: number): void {
  element.setAttribute('data-line', String(line))
  element.setAttribute('data-line-end', String(line))
}

/**
 * Annotates rendered Mermaid flowchart SVG elements with `data-line` /
 * `data-line-end`. `lineOffset` is the number of source lines before the
 * diagram content (the opening fence line number).
 */
export function annotateMermaidSvg(
  svg: SVGSVGElement,
  sourceMap: FlowchartSourceMap,
  lineOffset: number,
): number {
  let count = 0
  const knownNodeIds = [...sourceMap.nodes.keys()].sort((a, b) => b.length - a.length)

  for (const element of Array.from(svg.querySelectorAll('g.node'))) {
    const svgId = element.getAttribute('id') ?? ''
    const nodeId =
      knownNodeIds.find((id) => svgId.includes(`flowchart-${id}-`)) ?? extractNodeId(svgId)
    const line = nodeId ? sourceMap.nodes.get(nodeId) : undefined
    if (line === undefined) continue
    setLine(element, line + lineOffset)
    count += 1
  }

  for (const element of Array.from(svg.querySelectorAll('path.flowchart-link'))) {
    const dataId = element.getAttribute('data-id') ?? element.getAttribute('id') ?? ''
    const match = dataId.match(/L_(.+)_(.+)_(\d+)$/)
    if (!match) continue
    const from = match[1]!
    const to = match[2]!
    const nth = Number(match[3]!)
    const matches = sourceMap.edges.filter((edge) => edge.from === from && edge.to === to)
    const edge = matches[nth] ?? matches[0]
    if (!edge) continue
    setLine(element, edge.line + lineOffset)
    count += 1
  }

  return count
}
