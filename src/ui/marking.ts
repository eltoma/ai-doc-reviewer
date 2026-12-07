import type { Annotation } from '../core/types'

type LineRange = [number, number]

export function carrierRange(element: Element): LineRange | null {
  const start = Number(element.getAttribute('data-line'))
  if (!Number.isInteger(start) || start < 1) return null
  const endValue = Number(element.getAttribute('data-line-end') ?? start)
  const end = Number.isInteger(endValue) && endValue >= start ? endValue : start
  return [start, end]
}

function intersects(elementRange: LineRange, annotationRange: LineRange): boolean {
  return elementRange[0] <= annotationRange[1] && elementRange[1] >= annotationRange[0]
}

function depth(element: Element): number {
  let value = 0
  let current: Element | null = element
  while (current?.parentElement) {
    value += 1
    current = current.parentElement
  }
  return value
}

function addId(ids: Map<Element, string[]>, element: Element, id: string): void {
  const current = ids.get(element)
  if (current) current.push(id)
  else ids.set(element, [id])
}

/**
 * Marks the most specific carriers for each annotation:
 * - prefer carriers whose range is exactly the annotation range (block anchors,
 *   line-level diagram elements, paragraphs);
 * - otherwise use the deepest intersecting carriers so an ancestor block does
 *   not swallow a child marker.
 */
export function markAnnotations(
  root: ParentNode,
  annotations: readonly Annotation[],
): void {
  const carriers = Array.from(root.querySelectorAll<Element>('[data-line]'))
  const ranges = new Map<Element, LineRange>()

  for (const element of carriers) {
    element.classList.remove('adr-marked')
    element.removeAttribute('data-annotation-ids')
    const range = carrierRange(element)
    if (range) ranges.set(element, range)
  }

  const marked = new Map<Element, string[]>()

  for (const annotation of annotations) {
    const range = annotation.lines
    const intersecting = carriers.filter((element) => {
      const candidate = ranges.get(element)
      return candidate ? intersects(candidate, range) : false
    })
    if (intersecting.length === 0) continue

    const exact = intersecting.filter((element) => {
      const candidate = ranges.get(element)!
      return candidate[0] === range[0] && candidate[1] === range[1]
    })
    const deepestExact =
      exact.length > 0
        ? exact.filter(
            (element) =>
              !exact.some((other) => other !== element && element.contains(other)),
          )
        : []
    const chosen =
      deepestExact.length > 0
        ? deepestExact
        : intersecting.filter(
            (element) =>
              !intersecting.some(
                (other) => other !== element && element.contains(other),
              ),
          )

    for (const element of chosen.length > 0 ? chosen : intersecting) {
      addId(marked, element, annotation.id)
    }
  }

  for (const [element, ids] of marked) {
    element.classList.add('adr-marked')
    element.setAttribute('data-annotation-ids', ids.join(' '))
  }
}

/**
 * Finds the carrier to scroll to for an annotation. When several carriers
 * carry the same id, prefer the smallest range and then the deepest element.
 */
export function findAnnotationCarrier(
  root: ParentNode,
  id: string,
): HTMLElement | null {
  const candidates = Array.from(
    root.querySelectorAll<HTMLElement>('[data-annotation-ids]'),
  ).filter((element) =>
    (element.getAttribute('data-annotation-ids') ?? '')
      .split(/\s+/)
      .includes(id),
  )
  if (candidates.length === 0) return null

  candidates.sort((left, right) => {
    const leftRange = carrierRange(left) ?? [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER]
    const rightRange = carrierRange(right) ?? [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER]
    const span = (range: LineRange) => range[1] - range[0]
    return span(leftRange) - span(rightRange) || depth(right) - depth(left)
  })
  return candidates[0] ?? null
}
