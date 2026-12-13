import { annotateMermaidSvg, parseFlowchartSource } from './mermaidMap'
import { sanitizeSvg } from './sanitize'

export interface DiagramResult {
  svg: string
  lineLevel: boolean
}

export interface RenderDiagramOptions {
  lineOffset: number
  remoteEnabled: boolean
}

const DIAGRAM_LANGUAGES = new Set([
  'mermaid',
  'plantuml',
  'puml',
  'dot',
  'graphviz',
  'd2',
  'excalidraw',
])

export function isDiagramLanguage(language: string): boolean {
  return DIAGRAM_LANGUAGES.has(language.toLowerCase())
}

function normalizeOrigin(value: string): string | null {
  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (url.username || url.password) return null
    return url.origin
  } catch {
    return null
  }
}

function configuredKrokiAllowedOrigins(): string[] | null {
  const raw: string | undefined = import.meta.env.VITE_ADR_KROKI_ALLOWED_ORIGINS
  if (raw === undefined) return null
  return raw
    .split(',')
    .map((entry: string) => normalizeOrigin(entry.trim()))
    .filter((origin): origin is string => origin !== null)
}

/**
 * Fail-closed endpoint validation: http(s), no credentials, no query/hash,
 * and inside the explicit allowlist when one is configured. A configured but
 * invalid/empty allowlist rejects every endpoint.
 */
export function validateKrokiEndpoint(
  value: string | undefined,
  allowedOrigins: readonly string[] | null = null,
): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (url.username || url.password) return null
    if (url.search || url.hash) return null
    if (allowedOrigins !== null && !allowedOrigins.includes(url.origin)) return null
    return url.toString().replace(/\/+$/, '')
  } catch {
    return null
  }
}

export function configuredKrokiEndpoint(): string | null {
  return validateKrokiEndpoint(
    import.meta.env.VITE_ADR_KROKI_ENDPOINT,
    configuredKrokiAllowedOrigins(),
  )
}

export interface PreparedPlantUml {
  lines: string[]
  /** Lines inserted before the original content (and before diagram elements). */
  leadingInserted: number
}

/** Ensures PlantUML emits source-line metadata and tracks leading insertions. */
export function preparePlantUml(lines: string[]): PreparedPlantUml {
  const startIndex = lines.findIndex((line) =>
    line.trim().toLowerCase().startsWith('@startuml'),
  )
  if (startIndex < 0) {
    return {
      lines: ['@startuml', '!pragma svginteractive true', ...lines, '@enduml'],
      leadingInserted: 2,
    }
  }
  if (lines.some((line) => /^\s*!pragma\s+svginteractive\s+true/i.test(line))) {
    return { lines, leadingInserted: 0 }
  }
  const result = [...lines]
  result.splice(startIndex + 1, 0, '!pragma svginteractive true')
  return { lines: result, leadingInserted: 1 }
}

export function ensurePlantUmlPragma(lines: string[]): string[] {
  return preparePlantUml(lines).lines
}

/**
 * PlantUML emits 0-based physical indexes in the generated SVG. Convert one to
 * the document's 1-based line, accounting for lines inserted before the content.
 */
export function plantUmlAbsoluteLine(
  rawLine: number,
  fenceStartLine: number,
  leadingInserted: number,
): number {
  return rawLine - leadingInserted + fenceStartLine + 1
}

function injectId(line: string, id: string): string {
  const semiIndex = line.lastIndexOf(';')
  const suffix = semiIndex >= 0 ? line.slice(semiIndex) : ''
  const body = semiIndex >= 0 ? line.slice(0, semiIndex) : line
  const close = body.lastIndexOf(']')
  if (close >= 0) {
    return `${body.slice(0, close)} id="${id}"${body.slice(close)}${suffix}`
  }
  return `${body} [id="${id}"]${suffix}`
}

/**
 * Adds stable `id="adr-line-N"` attributes to simple DOT node/edge statements.
 * Multi-statement or multi-edge lines are left untouched (block-level fallback).
 */
export function injectDotIds(source: string, lineOffset: number): string {
  return source
    .split(/\r\n|\r|\n/)
    .map((line, index) => {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('#')) return line
      if (
        /^(digraph|graph|subgraph|node|edge|rankdir|label|compound|cluster)\b/.test(
          trimmed,
        )
      ) {
        return line
      }
      if (trimmed === '{' || trimmed === '}' || trimmed.startsWith('{')) return line

      const arrowCount = (trimmed.match(/->|--/g) ?? []).length
      const isEdge = arrowCount > 0
      const isNode = /^("[^"]+"|[\w一-鿿]+)\s*(\[[^\]]*\])?\s*;?$/.test(
        trimmed,
      )
      if (!isEdge && !isNode) return line
      if (isEdge && arrowCount > 1) return line
      if (/\bid\s*=/.test(trimmed)) return line
      return injectId(line, `adr-line-${index + 1 + lineOffset}`)
    })
    .join('\n')
}

let plantUmlModule: Promise<typeof import('@plantuml/core')> | undefined

async function renderPlantUml(
  source: string,
  offset: number,
): Promise<DiagramResult | null> {
  plantUmlModule ??= import('@plantuml/core')
  const { renderToString } = await plantUmlModule
  const original = source.split(/\r\n|\r|\n/)
  const prepared = preparePlantUml(original)

  const svg = await new Promise<string>((resolve, reject) => {
    try {
      renderToString(prepared.lines, resolve, reject)
    } catch (error) {
      reject(error)
    }
  })

  const holder = document.createElement('div')
  holder.innerHTML = sanitizeSvg(svg)
  const svgElement = holder.querySelector('svg')
  if (!svgElement) return null

  let count = 0
  for (const element of Array.from(svgElement.querySelectorAll('[data-source-line]'))) {
    const relative = Number(element.getAttribute('data-source-line'))
    if (!Number.isInteger(relative) || relative < 1) continue
    const absolute = plantUmlAbsoluteLine(
      relative,
      offset,
      prepared.leadingInserted,
    )
    if (absolute < 1) continue
    element.setAttribute('data-line', String(absolute))
    element.setAttribute('data-line-end', String(absolute))
    count += 1
  }
  return { svg: holder.innerHTML, lineLevel: count > 0 }
}

let mermaidModule: Promise<typeof import('mermaid')> | undefined
let mermaidInitialized = false
let diagramCounter = 0

async function renderMermaid(
  source: string,
  offset: number,
): Promise<DiagramResult | null> {
  mermaidModule ??= import('mermaid')
  const mermaid = (await mermaidModule).default
  if (!mermaidInitialized) {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      htmlLabels: false,
      // On failure mermaid otherwise injects its "Syntax error" graphic into
      // document.body and leaves it there when render() throws.
      suppressErrorRendering: true,
    })
    mermaidInitialized = true
  }

  diagramCounter += 1
  const { svg } = await mermaid.render(`adr-diagram-${diagramCounter}`, source)
  const holder = document.createElement('div')
  holder.innerHTML = sanitizeSvg(svg)
  const svgElement = holder.querySelector('svg')
  if (!svgElement) return null

  let lineLevel = false
  try {
    const parsed = (await mermaid.parse(source)) as { diagramType?: string }
    if (/flowchart/.test(parsed.diagramType ?? '')) {
      const mapped = annotateMermaidSvg(
        svgElement as SVGSVGElement,
        parseFlowchartSource(source),
        offset,
      )
      const candidates = svgElement.querySelectorAll(
        'g.node, path.flowchart-link',
      ).length
      lineLevel = mapped > 0 && mapped >= candidates
    }
  } catch {
    // block-level fallback
  }
  return { svg: holder.innerHTML, lineLevel }
}

type VizInstance = {
  renderString: (source: string, options?: { format?: string }) => string
}

let vizPromise: Promise<VizInstance> | undefined

async function getViz(): Promise<VizInstance> {
  if (!vizPromise) {
    vizPromise = import('@viz-js/viz').then(async ({ instance }) => {
      const viz = await instance()
      return viz as unknown as VizInstance
    })
  }
  return vizPromise
}

async function renderGraphviz(
  source: string,
  offset: number,
): Promise<DiagramResult | null> {
  const viz = await getViz()
  const svg = viz.renderString(injectDotIds(source, offset), { format: 'svg' })
  const holder = document.createElement('div')
  holder.innerHTML = sanitizeSvg(svg)
  const svgElement = holder.querySelector('svg')
  if (!svgElement) return null

  let count = 0
  for (const element of Array.from(svgElement.querySelectorAll('[id^="adr-line-"]'))) {
    const id = element.getAttribute('id') ?? ''
    const line = Number(id.slice('adr-line-'.length))
    if (!Number.isInteger(line) || line < 1) continue
    element.setAttribute('data-line', String(line))
    element.setAttribute('data-line-end', String(line))
    count += 1
  }
  const candidates = svgElement.querySelectorAll('g.node, g.edge').length
  return { svg: holder.innerHTML, lineLevel: count > 0 && count >= candidates }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function deflateBase64Url(source: string): Promise<string | null> {
  if (typeof CompressionStream === 'undefined') return null
  const stream = new Blob([source]).stream().pipeThrough(new CompressionStream('deflate'))
  const buffer = await new Response(stream).arrayBuffer()
  return toBase64Url(new Uint8Array(buffer))
}

const REMOTE_TIMEOUT_MS = 15_000
const REMOTE_MAX_BYTES = 5 * 1024 * 1024

async function renderRemote(
  type: string,
  source: string,
  remoteEnabled: boolean,
): Promise<DiagramResult | null> {
  if (!remoteEnabled) return null
  const endpoint = configuredKrokiEndpoint()
  if (!endpoint) return null
  const encoded = await deflateBase64Url(source)
  if (!encoded) return null
  try {
    const response = await fetch(`${endpoint}/${type}/svg/${encoded}`, {
      redirect: 'error',
      signal: AbortSignal.timeout(REMOTE_TIMEOUT_MS),
    })
    if (!response.ok) return null
    const mediaType = response.headers
      .get('content-type')
      ?.split(';')[0]
      ?.trim()
      .toLowerCase()
    if (mediaType !== 'image/svg+xml') return null
    const declaredLength = Number(response.headers.get('content-length'))
    if (Number.isFinite(declaredLength) && declaredLength > REMOTE_MAX_BYTES) {
      return null
    }
    if (!response.body) return null

    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      total += value.byteLength
      if (total > REMOTE_MAX_BYTES) {
        await reader.cancel().catch(() => undefined)
        return null
      }
      chunks.push(value)
    }

    const bytes = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.byteLength
    }
    let svg: string
    try {
      svg = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      return null
    }
    return { svg: sanitizeSvg(svg), lineLevel: false }
  } catch {
    return null
  }
}

export async function renderDiagram(
  language: string,
  source: string,
  options: RenderDiagramOptions,
): Promise<DiagramResult | null> {
  const lang = language.toLowerCase()
  try {
    switch (lang) {
      case 'mermaid':
        return await renderMermaid(source, options.lineOffset)
      case 'plantuml':
      case 'puml':
        return await renderPlantUml(source, options.lineOffset)
      case 'dot':
      case 'graphviz':
        return await renderGraphviz(source, options.lineOffset)
      case 'd2':
        return await renderRemote('d2', source, options.remoteEnabled)
      case 'excalidraw':
        return await renderRemote('excalidraw', source, options.remoteEnabled)
      default:
        return null
    }
  } catch {
    return null
  }
}
