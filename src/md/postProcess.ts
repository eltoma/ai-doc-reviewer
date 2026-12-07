import { isDiagramLanguage, renderDiagram } from './diagrams'

export interface PostProcessOptions {
  sourcePath?: string | undefined
  remoteEnabled: boolean
  assetResolver?: ((src: string) => string | null) | undefined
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
      const language = pre.dataset.lang ?? ''
      if (!isDiagramLanguage(language)) return
      const bounds = lineBounds(pre)
      if (!bounds) return
      const source = fenceSource(pre)
      const result = await renderDiagram(language, source, {
        lineOffset: bounds.start,
        remoteEnabled: options.remoteEnabled,
      })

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
      container.innerHTML = result.svg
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

function resolveAssetPath(sourcePath: string, src: string): string | null {
  try {
    const docUrl = new URL(`file://${sourcePath}`)
    return decodeURIComponent(new URL(src, docUrl).pathname)
  } catch {
    return null
  }
}

async function processImages(
  root: HTMLElement,
  options: PostProcessOptions,
): Promise<void> {
  const images = Array.from(root.querySelectorAll<HTMLImageElement>('img'))
  for (const image of images) {
    const rawSrc = image.getAttribute('src') ?? ''
    if (!rawSrc) continue
    image.draggable = false
    image.loading = 'lazy'

    const isAbsolute = /^(https?:|data:|blob:)/i.test(rawSrc)
    if (!isAbsolute) {
      let resolvedUrl = options.assetResolver?.(rawSrc) ?? null
      if (!resolvedUrl && options.sourcePath) {
        const resolved = resolveAssetPath(options.sourcePath, rawSrc)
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

/** Renders diagrams and resolves images after markdown HTML is mounted. */
export async function postProcessDocument(
  root: HTMLElement,
  options: PostProcessOptions,
): Promise<void> {
  await Promise.allSettled([
    processDiagrams(root, options),
    processImages(root, options),
  ])
}
