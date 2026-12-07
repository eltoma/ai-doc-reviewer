import { resolveLocalAssetPath } from './assetPath'
import { isDiagramLanguage, renderDiagram } from './diagrams'
import { sanitizeSvg } from './sanitize'

export interface PostProcessOptions {
  sourcePath?: string | undefined
  remoteEnabled: boolean
  assetResolver?: ((src: string) => string | null) | undefined
  signal?: AbortSignal | undefined
}

function fenceSource(pre: HTMLPreElement): string {
  const lines = Array.from(pre.querySelectorAll('.line'))
  if (lines.length > 0) {
    return lines.map((line) => line.textContent ?? '').join('\n')
  }
  return pre.querySelector('code')?.textContent ?? pre.textContent ?? ''
}

function lineBounds(element: Element): { start: number; end: number } | null {
  const start = Number(element.getAttribute('data-line'))
  if (!Number.isInteger(start) || start < 1) return null
  const endValue = Number(element.getAttribute('data-line-end') ?? start)
  const end = Number.isInteger(endValue) && endValue >= start ? endValue : start
  return { start, end }
}

function annotateButton(
  start: number,
  end: number,
  label: string,
): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'adr-block-annotate'
  button.textContent = label
  button.dataset.annotateLine = String(start)
  button.dataset.annotateEnd = String(end)
  return button
}

function granularityBadge(lineLevel: boolean): HTMLSpanElement {
  const badge = document.createElement('span')
  badge.className = 'adr-granularity'
  badge.textContent = lineLevel ? '行级锚定' : '块级锚定'
  return badge
}

async function processDiagrams(
  root: HTMLElement,
  options: PostProcessOptions,
): Promise<void> {
  const fences = Array.from(root.querySelectorAll<HTMLPreElement>('pre[data-lang]'))
  await Promise.all(
    fences.map(async (pre) => {
      if (options.signal?.aborted) return
      const language = pre.dataset.lang ?? ''
      if (!isDiagramLanguage(language)) return
      const bounds = lineBounds(pre)
      if (!bounds) return
      const source = fenceSource(pre)
      const result = await renderDiagram(language, source, {
        lineOffset: bounds.start,
        remoteEnabled: options.remoteEnabled,
      })
      if (options.signal?.aborted) return

      if (!result) {
        const wrapper = document.createElement('div')
        wrapper.className = 'adr-diagram adr-diagram--source'
        wrapper.dataset.line = String(bounds.start)
        wrapper.dataset.lineEnd = String(bounds.end)
        wrapper.dataset.lang = language
        wrapper.dataset.granularity = 'block'
        pre.replaceWith(wrapper)
        wrapper.appendChild(pre)
        wrapper.appendChild(granularityBadge(false))
        wrapper.appendChild(annotateButton(bounds.start, bounds.end, '批注'))
        return
      }

      const container = document.createElement('div')
      container.className = 'adr-diagram'
      container.dataset.line = String(bounds.start)
      container.dataset.lineEnd = String(bounds.end)
      container.dataset.lang = language
      container.dataset.granularity = result.lineLevel ? 'line' : 'block'
      container.innerHTML = sanitizeSvg(result.svg)
      if (!result.lineLevel) {
        // A partial mapping must behave as one block: inner line attributes
        // would otherwise offer line-level anchors despite the block badge.
        for (const element of Array.from(container.querySelectorAll('[data-line]'))) {
          element.removeAttribute('data-line')
          element.removeAttribute('data-line-end')
        }
      }
      container.appendChild(granularityBadge(result.lineLevel))
      container.appendChild(
        annotateButton(
          bounds.start,
          bounds.end,
          result.lineLevel ? '整块批注' : '批注',
        ),
      )
      pre.replaceWith(container)
    }),
  )
}

async function processImages(
  root: HTMLElement,
  options: PostProcessOptions,
): Promise<void> {
  const images = Array.from(root.querySelectorAll<HTMLImageElement>('img'))
  for (const image of images) {
    if (options.signal?.aborted) return
    const rawSrc = image.getAttribute('src') ?? ''
    if (!rawSrc) continue
    image.draggable = false
    image.loading = 'lazy'

    if (/^(?:https?:)?\/\//i.test(rawSrc)) {
      const placeholder = document.createElement('span')
      placeholder.className = 'adr-image-missing'
      placeholder.textContent = `[远程图片已跳过：${rawSrc}]`
      image.replaceWith(placeholder)
      continue
    }

    const isAbsolute = /^(data:|blob:)/i.test(rawSrc)
    if (!isAbsolute) {
      let resolvedUrl = options.assetResolver?.(rawSrc) ?? null
      if (!resolvedUrl && options.sourcePath) {
        const resolved = resolveLocalAssetPath(options.sourcePath, rawSrc)
        if (resolved) resolvedUrl = `/api/asset?path=${encodeURIComponent(resolved)}`
      }
      if (!resolvedUrl) {
        const placeholder = document.createElement('span')
        placeholder.className = 'adr-image-missing'
        placeholder.textContent = `[图片：${rawSrc}（需在目录模式下查看）]`
        image.replaceWith(placeholder)
        continue
      }
      image.src = resolvedUrl
    }

    if (image.parentElement?.classList.contains('adr-image-wrap')) continue
    const carrier = image.closest('[data-line]')
    if (!carrier) continue
    const bounds = lineBounds(carrier)
    if (!bounds) continue

    const wrapper = document.createElement('span')
    wrapper.className = 'adr-image-wrap'
    image.replaceWith(wrapper)
    wrapper.appendChild(image)
    wrapper.appendChild(annotateButton(bounds.start, bounds.end, '批注'))
  }
}

/**
 * Renders diagrams and resolves images after markdown HTML is mounted.
 * Callers must reset `root` to the raw rendered HTML before each run; the
 * signal stops stale runs from mutating a newer document.
 */
export async function postProcessDocument(
  root: HTMLElement,
  options: PostProcessOptions,
): Promise<void> {
  await Promise.allSettled([
    processDiagrams(root, options),
    processImages(root, options),
  ])
}
